import { NextResponse } from "next/server";
import { isAuthorizedRequest } from "@/lib/admin-auth";
import { isLocale } from "@/lib/i18n";
import {
  CONTENT_SECTIONS,
  getContentEditorPayload,
  getSiteContacts,
  resetLocaleSection,
  saveLocaleSection,
  saveSiteContacts,
  type ContentSection,
} from "@/lib/site-content";

export async function GET(request: Request) {
  if (!(await isAuthorizedRequest(request))) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const localeRaw = searchParams.get("locale") || "kk";
  if (!isLocale(localeRaw)) {
    return NextResponse.json({ ok: false, error: "invalid_locale" }, { status: 400 });
  }

  const [contacts, content] = await Promise.all([
    getSiteContacts(),
    getContentEditorPayload(localeRaw),
  ]);

  return NextResponse.json({ ok: true, contacts, content });
}

export async function PUT(request: Request) {
  if (!(await isAuthorizedRequest(request))) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  let body: {
    kind?: "contacts" | "section" | "reset-section";
    locale?: string;
    section?: string;
    data?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  if (body.kind === "contacts") {
    const contacts = await saveSiteContacts(
      (body.data || {}) as Parameters<typeof saveSiteContacts>[0],
    );
    return NextResponse.json({ ok: true, contacts });
  }

  if (!body.locale || !isLocale(body.locale)) {
    return NextResponse.json({ ok: false, error: "invalid_locale" }, { status: 400 });
  }

  const section = String(body.section || "") as ContentSection;
  if (!CONTENT_SECTIONS.includes(section)) {
    return NextResponse.json({ ok: false, error: "invalid_section" }, { status: 400 });
  }

  if (body.kind === "reset-section") {
    await resetLocaleSection(body.locale, section);
    const content = await getContentEditorPayload(body.locale);
    return NextResponse.json({ ok: true, content });
  }

  if (body.kind === "section") {
    await saveLocaleSection(body.locale, section, body.data);
    const content = await getContentEditorPayload(body.locale);
    return NextResponse.json({ ok: true, content });
  }

  return NextResponse.json({ ok: false, error: "invalid_kind" }, { status: 400 });
}
