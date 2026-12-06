import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import type { CardDraft, LetterRecord, OutboxLetterSummary } from "./types";

const DATA_DIR = (process.env.DATA_DIR ? path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR) : path.join(process.cwd(), "data"));
const DB_PATH = path.join(DATA_DIR, "cards.db");

let dbInstance: Database.Database | null = null;

function getDb(): Database.Database {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("cache_size = -8192");

  db.exec(`
    CREATE TABLE IF NOT EXISTS letters (
      id TEXT PRIMARY KEY,
      outbox_token TEXT NOT NULL,
      recipient_name TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL,
      deliver_at TEXT,
      created_at TEXT NOT NULL,
      opened_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_letters_outbox_token ON letters(outbox_token);

    CREATE TABLE IF NOT EXISTS letter_stars (
      letter_id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cdks (
      code TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'unused',
      used_at TEXT,
      letter_id TEXT UNIQUE,
      used_session_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cdks_status ON cdks(status);
  `);

  dbInstance = db;
  return db;
}

export function createLetter(params: {
  id: string;
  outboxToken: string;
  recipientName: string;
  draft: CardDraft;
  deliverAt: string | null;
}): LetterRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const payloadJson = JSON.stringify(params.draft);

  db.prepare(
    `INSERT INTO letters (id, outbox_token, recipient_name, payload_json, deliver_at, created_at, opened_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL)`
  ).run(
    params.id,
    params.outboxToken,
    params.recipientName,
    payloadJson,
    params.deliverAt,
    now
  );

  return {
    id: params.id,
    outbox_token: params.outboxToken,
    recipient_name: params.recipientName,
    draft: params.draft,
    deliver_at: params.deliverAt,
    created_at: now,
    opened_at: null,
  };
}

export function getLetterById(id: string): LetterRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, outbox_token, recipient_name, payload_json, deliver_at, created_at, opened_at
       FROM letters WHERE id = ?`
    )
    .get(id) as
    | {
        id: string;
        outbox_token: string;
        recipient_name: string;
        payload_json: string;
        deliver_at: string | null;
        created_at: string;
        opened_at: string | null;
      }
    | undefined;

  if (!row) return null;

  return {
    id: row.id,
    outbox_token: row.outbox_token,
    recipient_name: row.recipient_name,
    draft: JSON.parse(row.payload_json) as CardDraft,
    deliver_at: row.deliver_at,
    created_at: row.created_at,
    opened_at: row.opened_at,
  };
}

export function markLetterOpened(id: string): string | null {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE letters SET opened_at = COALESCE(opened_at, ?) WHERE id = ?`
  ).run(now, id);

  const row = db
    .prepare(`SELECT opened_at FROM letters WHERE id = ?`)
    .get(id) as { opened_at: string | null } | undefined;

  return row?.opened_at ?? null;
}

export interface CdkRecord {
  code: string;
  status: "unused" | "used";
  used_at: string | null;
  letter_id: string | null;
  used_session_id: string | null;
  created_at: string;
}

export function getCdkByCode(code: string): CdkRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT code, status, used_at, letter_id, used_session_id, created_at
       FROM cdks WHERE code = ?`
    )
    .get(code) as CdkRecord | undefined;
  return row ?? null;
}

export type RedeemLetterResult =
  | {
      ok: true;
      reused: boolean;
      record: LetterRecord;
    }
  | {
      ok: false;
      reason: "NOT_FOUND" | "ALREADY_USED";
    };

/**
 * 在同一个 SQLite IMMEDIATE 事务中保存寄件记录并原子核销 CDK：
 * - 并发/多设备提交同一 CDK 时，仅第一笔能完成核销；
 * - 若原寄件会话（相同 sessionId）因网络超时重试，直接返回已保存的同一条寄件记录；
 * - 若保存寄件记录失败抛错，事务自动回滚，CDK 保持 unused 允许重试。
 */
export function createLetterWithCdk(params: {
  cdkCode: string;
  sessionId: string;
  id: string;
  outboxToken: string;
  recipientName: string;
  draft: CardDraft;
  deliverAt: string | null;
}): RedeemLetterResult {
  const db = getDb();

  const runTx = db.transaction((): RedeemLetterResult => {
    const cdk = db
      .prepare(
        `SELECT code, status, used_at, letter_id, used_session_id, created_at
         FROM cdks WHERE code = ?`
      )
      .get(params.cdkCode) as CdkRecord | undefined;

    if (!cdk) {
      return { ok: false, reason: "NOT_FOUND" };
    }

    if (cdk.status === "used") {
      // 原寄件会话超时重试：幂等返回已有的寄件记录
      if (cdk.used_session_id === params.sessionId && cdk.letter_id) {
        const existing = getLetterById(cdk.letter_id);
        if (existing) {
          return { ok: true, reused: true, record: existing };
        }
      }
      return { ok: false, reason: "ALREADY_USED" };
    }

    const now = new Date().toISOString();
    const payloadJson = JSON.stringify(params.draft);

    db.prepare(
      `INSERT INTO letters (id, outbox_token, recipient_name, payload_json, deliver_at, created_at, opened_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL)`
    ).run(
      params.id,
      params.outboxToken,
      params.recipientName,
      payloadJson,
      params.deliverAt,
      now
    );

    const upd = db
      .prepare(
        `UPDATE cdks
         SET status = 'used', used_at = ?, letter_id = ?, used_session_id = ?
         WHERE code = ? AND status = 'unused'`
      )
      .run(now, params.id, params.sessionId, params.cdkCode);

    if (upd.changes !== 1) {
      throw new Error("CDK_CONCURRENT_CONFLICT");
    }

    return {
      ok: true,
      reused: false,
      record: {
        id: params.id,
        outbox_token: params.outboxToken,
        recipient_name: params.recipientName,
        draft: params.draft,
        deliver_at: params.deliverAt,
        created_at: now,
        opened_at: null,
      },
    };
  });

  return runTx.immediate();
}

export function getLetterSummaryById(id: string): OutboxLetterSummary | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, recipient_name, payload_json, deliver_at, created_at, opened_at
       FROM letters WHERE id = ?`
    )
    .get(id) as
    | {
        id: string;
        recipient_name: string;
        payload_json: string;
        deliver_at: string | null;
        created_at: string;
        opened_at: string | null;
      }
    | undefined;

  if (!row) return null;
  let templateId = "forest-robin";
  try {
    const parsed = JSON.parse(row.payload_json) as Partial<CardDraft>;
    if (parsed.templateId) templateId = parsed.templateId;
  } catch {
    // ignore
  }
  return {
    id: row.id,
    recipient_name: row.recipient_name,
    starred_at: getLetterStar(row.id),
    template_id: templateId,
    deliver_at: row.deliver_at,
    created_at: row.created_at,
    opened_at: row.opened_at,
  };
}

export function getOutboxLettersByIds(ids: string[]): OutboxLetterSummary[] {
  if (ids.length === 0) return [];
  const db = getDb();
  const placeholders = ids.map(() => "?").join(",");
  const rows = db
    .prepare(
      `SELECT id, recipient_name, payload_json, deliver_at, created_at, opened_at
       FROM letters WHERE id IN (${placeholders}) ORDER BY created_at DESC`
    )
    .all(...ids) as Array<{
    id: string;
    recipient_name: string;
    payload_json: string;
    deliver_at: string | null;
    created_at: string;
    opened_at: string | null;
  }>;

  const stars = starDates(rows.map(row => row.id));
  return rows.map((row) => {
    let templateId = "forest-robin";
    try {
      const parsed = JSON.parse(row.payload_json) as Partial<CardDraft>;
      if (parsed.templateId) templateId = parsed.templateId;
    } catch {
      // ignore
    }
    return {
      id: row.id,
      recipient_name: row.recipient_name,
      starred_at: stars.get(row.id) ?? null,
      template_id: templateId,
      deliver_at: row.deliver_at,
      created_at: row.created_at,
      opened_at: row.opened_at,
    };
  });
}

export function getOutboxLetters(token: string): OutboxLetterSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, recipient_name, payload_json, deliver_at, created_at, opened_at
       FROM letters WHERE outbox_token = ? ORDER BY created_at DESC`
    )
    .all(token) as Array<{
    id: string;
    recipient_name: string;
    payload_json: string;
    deliver_at: string | null;
    created_at: string;
    opened_at: string | null;
  }>;

  const stars = starDates(rows.map(row => row.id));
  return rows.map((row) => {
    let templateId = "starlight-atelier";
    try {
      const parsed = JSON.parse(row.payload_json) as Partial<CardDraft>;
      if (parsed.templateId) templateId = parsed.templateId;
    } catch {
      // ignore malformed payload
    }
    return {
      id: row.id,
      recipient_name: row.recipient_name,
      starred_at: stars.get(row.id) ?? null,
      template_id: templateId,
      deliver_at: row.deliver_at,
      created_at: row.created_at,
      opened_at: row.opened_at,
    };
  });
}


export function getLetterStar(id: string): string | null {
  const row = getDb().prepare("SELECT created_at FROM letter_stars WHERE letter_id = ?").get(id) as {created_at: string} | undefined;
  return row?.created_at ?? null;
}

export function leaveLetterStar(id: string): string {
  const now = new Date().toISOString();
  getDb().prepare("INSERT OR IGNORE INTO letter_stars(letter_id, created_at) VALUES (?, ?)").run(id, now);
  return getLetterStar(id)!;
}

function starDates(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = getDb().prepare(`SELECT letter_id, created_at FROM letter_stars WHERE letter_id IN (${ids.map(() => "?").join(",")})`).all(...ids) as Array<{letter_id: string; created_at: string}>;
  return new Map(rows.map(row => [row.letter_id, row.created_at]));
}
