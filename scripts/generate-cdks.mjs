import Database from "better-sqlite3";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(PROJECT_ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "cards.db");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 5000");
db.exec(`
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

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function randomBlock(len) {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

function generateCode() {
  return `SL-${randomBlock(4)}-${randomBlock(4)}-${randomBlock(4)}`;
}

const args = process.argv.slice(2);
if (args.includes("--list")) {
  const rows = db
    .prepare("SELECT code, status, used_at, letter_id, created_at FROM cdks ORDER BY created_at DESC LIMIT 50")
    .all();
  console.table(rows);
  process.exit(0);
}

const count = Math.max(1, Math.min(500, parseInt(args[0] || "10", 10) || 10));
const now = new Date().toISOString();
const insert = db.prepare(
  "INSERT INTO cdks (code, status, used_at, letter_id, used_session_id, created_at) VALUES (?, 'unused', NULL, NULL, NULL, ?)"
);

const generated = [];
const run = db.transaction(() => {
  while (generated.length < count) {
    const code = generateCode();
    try {
      insert.run(code, now);
      generated.push(code);
    } catch (error) {
      if (error.code !== "SQLITE_CONSTRAINT_PRIMARYKEY") throw error;
    }
  }
});
run();

console.log(`已成功生成 ${generated.length} 个一次性 CDK（写入 ${DB_PATH}）：`);
for (const c of generated) {
  console.log(c);
}

db.close();
