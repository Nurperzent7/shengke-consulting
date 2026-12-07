import { createHmac, timingSafeEqual, randomBytes } from "crypto";
import { cookies } from "next/headers";
import { getPool, hasDatabase } from "@/lib/db";

export const ADMIN_COOKIE = "sk_admin_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

type SessionPayload = {
  v: number;
  iat: number;
};

let memorySessionVersion = 1;

async function ensureAdminMeta() {
  if (!hasDatabase()) return;
  const pool = await getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export function getAdminToken(): string | undefined {
  const value = process.env.APP_ADMIN_TOKEN?.trim();
  return value || undefined;
}

export function isValidAdminToken(candidate: string): boolean {
  const expected = getAdminToken();
  if (!expected || !candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function getSessionVersion(): Promise<number> {
  if (!hasDatabase()) return memorySessionVersion;
  await ensureAdminMeta();
  const pool = await getPool();
  const result = await pool.query(
    `SELECT value FROM admin_meta WHERE key = 'session_version' LIMIT 1`,
  );
  if (!result.rows[0]) {
    await pool.query(
      `INSERT INTO admin_meta (key, value) VALUES ('session_version', '1')
       ON CONFLICT (key) DO NOTHING`,
    );
    return 1;
  }
  const parsed = Number(result.rows[0].value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export async function bumpSessionVersion(): Promise<void> {
  if (!hasDatabase()) {
    memorySessionVersion += 1;
    return;
  }
  await ensureAdminMeta();
  const pool = await getPool();
  await pool.query(
    `INSERT INTO admin_meta (key, value, updated_at)
     VALUES ('session_version', '1', NOW())
     ON CONFLICT (key) DO UPDATE
     SET value = (COALESCE(NULLIF(admin_meta.value, ''), '0')::int + 1)::text,
         updated_at = NOW()`,
  );
}

function sign(payload: string, token: string): string {
  return createHmac("sha256", token).update(payload).digest("hex");
}

export async function createSessionCookieValue(): Promise<string | null> {
  const token = getAdminToken();
  if (!token) return null;
  const version = await getSessionVersion();
  const iat = Date.now();
  const body = `${version}.${iat}.${randomBytes(8).toString("hex")}`;
  return `${body}.${sign(body, token)}`;
}

export async function isValidSession(session: string | undefined): Promise<boolean> {
  const token = getAdminToken();
  if (!token || !session) return false;
  const parts = session.split(".");
  if (parts.length !== 4) return false;
  const [versionRaw, iatRaw, nonce, signature] = parts;
  const body = `${versionRaw}.${iatRaw}.${nonce}`;
  const expectedSig = sign(body, token);
  const a = Buffer.from(signature);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  const iat = Number(iatRaw);
  if (!Number.isFinite(iat) || Date.now() - iat > SESSION_TTL_MS || Date.now() < iat) {
    return false;
  }

  const version = Number(versionRaw);
  const current = await getSessionVersion();
  return version === current;
}

export async function requireAdminSession(): Promise<boolean> {
  const jar = await cookies();
  return isValidSession(jar.get(ADMIN_COOKIE)?.value);
}

export function readSessionFromRequest(request: Request): string | undefined {
  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const raw = request.headers.get("cookie") ?? "";
  const match = raw.match(new RegExp(`(?:^|;\\s*)${ADMIN_COOKIE}=([^;]+)`));
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

export async function isAuthorizedRequest(request: Request): Promise<boolean> {
  const token = getAdminToken();
  if (!token) return false;

  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    // Bearer still accepts the admin token itself for API tools.
    return isValidAdminToken(auth.slice(7).trim());
  }

  return isValidSession(readSessionFromRequest(request));
}

export type { SessionPayload };
