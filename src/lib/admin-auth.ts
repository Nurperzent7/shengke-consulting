import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "sk_admin_session";

function expectedSession(token: string): string {
  return createHmac("sha256", token).update("shengke-admin-v1").digest("hex");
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

export function sessionFromToken(token: string): string {
  return expectedSession(token);
}

export function isValidSession(session: string | undefined): boolean {
  const token = getAdminToken();
  if (!token || !session) return false;
  const expected = expectedSession(token);
  const a = Buffer.from(session);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function requireAdminSession(): Promise<boolean> {
  const jar = await cookies();
  return isValidSession(jar.get(ADMIN_COOKIE)?.value);
}

export function readBearerOrCookie(request: Request, cookieHeader?: string | null): string | undefined {
  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const raw = cookieHeader ?? request.headers.get("cookie") ?? "";
  const match = raw.match(new RegExp(`(?:^|;\\s*)${ADMIN_COOKIE}=([^;]+)`));
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

export function isAuthorizedRequest(request: Request): boolean {
  const token = getAdminToken();
  if (!token) return false;

  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return isValidAdminToken(auth.slice(7).trim());
  }

  const session = readBearerOrCookie(request);
  return isValidSession(session);
}
