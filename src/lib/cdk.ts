import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const CDK_COOKIE_NAME = "starlight_cdk_session";
export const CDK_COOKIE_TTL_SEC = 60 * 60 * 24; // 24 小时有效期，足够反复改卡、预览、刷新

export const OUTBOX_COOKIE_NAME = "starlight_outbox_owner";
export const OUTBOX_COOKIE_TTL_SEC = 60 * 60 * 24 * 30; // 30 天有效期，仅限本机查看自己寄出的贺卡

const DATA_DIR = (process.env.DATA_DIR ? path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR) : path.join(process.cwd(), "data"));
const SECRET_PATH = path.join(DATA_DIR, ".cdk_secret");

let cachedSecret: string | null = null;

function getCookieSecret(): string {
  if (process.env.CDK_COOKIE_SECRET) {
    return process.env.CDK_COOKIE_SECRET;
  }
  if (cachedSecret) return cachedSecret;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(SECRET_PATH)) {
    const existing = fs.readFileSync(SECRET_PATH, "utf8").trim();
    if (existing.length >= 32) {
      cachedSecret = existing;
      return existing;
    }
  }
  const generated = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(SECRET_PATH, generated, { mode: 0o600 });
  cachedSecret = generated;
  return generated;
}

export interface CdkSessionPayload {
  code: string;
  sessionId: string;
  exp: number; // Unix timestamp in seconds
}

export function normalizeCdkCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function maskCdkCode(code: string): string {
  if (code.length <= 6) return "******";
  return `${code.slice(0, 4)}****${code.slice(-4)}`;
}

export function signCdkCookie(payload: CdkSessionPayload): string {
  const secret = getCookieSecret();
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifyCdkCookie(token: string | undefined): CdkSessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  const secret = getCookieSecret();
  const expectedSig = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as CdkSessionPayload;
    if (!parsed.code || !parsed.sessionId || typeof parsed.exp !== "number") {
      return null;
    }
    if (Math.floor(Date.now() / 1000) > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface OutboxOwnerPayload {
  tokens: string[];
  letterIds: string[];
}

export function signOutboxOwnerCookie(payload: OutboxOwnerPayload): string {
  const secret = getCookieSecret();
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifyOutboxOwnerCookie(token: string | undefined): OutboxOwnerPayload {
  const empty: OutboxOwnerPayload = { tokens: [], letterIds: [] };
  if (!token) return empty;
  const parts = token.split(".");
  if (parts.length !== 2) return empty;
  const [data, sig] = parts;
  if (!data || !sig) return empty;

  const secret = getCookieSecret();
  const expectedSig = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return empty;
  }

  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as Partial<OutboxOwnerPayload>;
    return {
      tokens: Array.isArray(parsed.tokens) ? parsed.tokens.slice(-10) : [],
      letterIds: Array.isArray(parsed.letterIds) ? parsed.letterIds.slice(-30) : [],
    };
  } catch {
    return empty;
  }
}
