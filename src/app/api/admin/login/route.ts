import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  createSessionCookieValue,
  getAdminToken,
  isValidAdminToken,
} from "@/lib/admin-auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!getAdminToken()) {
    return NextResponse.json(
      { ok: false, error: "admin_token_not_configured" },
      { status: 503 },
    );
  }

  const limited = rateLimit(`admin-login:${clientIp(request)}`, 10, 15 * 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let body: { token?: string };
  try {
    body = (await request.json()) as { token?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const token = String(body.token || "").trim();
  if (!isValidAdminToken(token)) {
    return NextResponse.json({ ok: false, error: "invalid_token" }, { status: 401 });
  }

  const session = await createSessionCookieValue();
  if (!session) {
    return NextResponse.json({ ok: false, error: "admin_token_not_configured" }, { status: 503 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: ADMIN_COOKIE,
    value: session,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return response;
}
