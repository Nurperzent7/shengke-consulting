import { NextResponse } from "next/server";
import { storeLead } from "@/lib/leads";
import { sendLeadEmail } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const MAX_BODY_BYTES = 8_000;

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return NextResponse.json({ ok: false, error: "unsupported_media_type" }, { status: 415 });
    }

    const lengthHeader = request.headers.get("content-length");
    if (lengthHeader && Number(lengthHeader) > MAX_BODY_BYTES) {
      return NextResponse.json({ ok: false, error: "payload_too_large" }, { status: 413 });
    }

    const ip = clientIp(request);
    const limited = rateLimit(`consultation:${ip}`, 8, 60_000);
    const globalLimited = rateLimit("consultation:global", 120, 60_000);
    if (!limited.ok || !globalLimited.ok) {
      const retryAfter = Math.max(limited.retryAfterSec, globalLimited.retryAfterSec);
      return NextResponse.json(
        { ok: false, error: "rate_limited" },
        { status: 429, headers: { "Retry-After": String(retryAfter) } },
      );
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) {
      return NextResponse.json({ ok: false, error: "payload_too_large" }, { status: 413 });
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
    }

    // Honeypot — bots fill hidden fields.
    if (String(body.website || "").trim()) {
      return NextResponse.json({ ok: true });
    }

    const name = String(body.name || "").trim().slice(0, 120);
    const phone = String(body.phone || "").trim().slice(0, 40);
    const topic = String(body.topic || "").trim().slice(0, 120);
    const date = String(body.date || "").trim().slice(0, 40);
    const time = String(body.time || "").trim().slice(0, 40);
    const consent = Boolean(body.consent);

    if (!name || !phone || !topic || !date || !time || !consent) {
      return NextResponse.json({ ok: false, error: "missing_fields" }, { status: 400 });
    }

    const email = String(body.email || "").trim().slice(0, 160) || undefined;
    const payload = {
      type: "consultation" as const,
      name,
      phone,
      topic,
      date,
      time,
      format: String(body.format || "").trim().slice(0, 40) || undefined,
      company: String(body.company || "").trim().slice(0, 160) || undefined,
      email,
      locale: String(body.locale || "").trim().slice(0, 8) || undefined,
    };

    await storeLead(payload);

    try {
      await sendLeadEmail(payload);
    } catch {
      console.error("[consultation-email]", { status: "failed" });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
