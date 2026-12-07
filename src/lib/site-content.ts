import { revalidatePath } from "next/cache";
import { contacts as defaultContacts, locales, type Locale } from "@/lib/constants";
import { deepMerge } from "@/lib/deep-merge";
import { getPool, hasDatabase } from "@/lib/db";
import type { SiteContacts } from "@/lib/site-types";
import { messages } from "@/messages";
import type { Messages } from "@/messages/types";

export type { SiteContacts } from "@/lib/site-types";

export type ContentSection =
  | "hero"
  | "stats"
  | "aboutPreview"
  | "aboutPage"
  | "legalEntity"
  | "team"
  | "cases"
  | "partnerNetwork"
  | "results"
  | "footer";

const CONTENT_SECTIONS: ContentSection[] = [
  "hero",
  "stats",
  "aboutPreview",
  "aboutPage",
  "legalEntity",
  "team",
  "cases",
  "partnerNetwork",
  "results",
  "footer",
];

type MemoryStore = {
  contacts: Partial<SiteContacts> | null;
  content: Record<string, Partial<Messages>>;
};

const memory: MemoryStore = {
  contacts: null,
  content: {},
};

let schemaReady: Promise<void> | null = null;

async function ensureSchema() {
  if (!hasDatabase()) return;
  if (!schemaReady) {
    schemaReady = (async () => {
      const pool = await getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS site_contacts (
          id TEXT PRIMARY KEY DEFAULT 'default',
          data JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS site_content (
          locale TEXT NOT NULL,
          section TEXT NOT NULL,
          data JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (locale, section)
        );
        CREATE TABLE IF NOT EXISTS admin_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function withDerivedPhones(input: Partial<SiteContacts>): Partial<SiteContacts> {
  const next = { ...input };
  if (typeof next.alikhan === "string") next.alikhanTel = `+${digitsOnly(next.alikhan)}`;
  if (typeof next.tax === "string") next.taxTel = `+${digitsOnly(next.tax)}`;
  if (typeof next.luoChina === "string") next.luoChinaTel = `+${digitsOnly(next.luoChina)}`;
  if (typeof next.luoKz === "string") next.luoKzTel = `+${digitsOnly(next.luoKz)}`;
  if (typeof next.whatsapp === "string") {
    next.whatsapp = digitsOnly(next.whatsapp);
    next.whatsappUrl = `https://wa.me/${next.whatsapp}`;
  } else if (typeof next.alikhan === "string") {
    next.whatsapp = digitsOnly(next.alikhan);
    next.whatsappUrl = `https://wa.me/${next.whatsapp}`;
  }
  return next;
}

function pickSection(dict: Messages, section: ContentSection): unknown {
  return dict[section];
}

export async function getSiteContacts(): Promise<SiteContacts> {
  await ensureSchema();
  if (hasDatabase()) {
    const pool = await getPool();
    const result = await pool.query(`SELECT data FROM site_contacts WHERE id = 'default' LIMIT 1`);
    const override = (result.rows[0]?.data || {}) as Partial<SiteContacts>;
    return deepMerge(defaultContacts, withDerivedPhones(override));
  }
  return deepMerge(defaultContacts, withDerivedPhones(memory.contacts || {}));
}

export async function saveSiteContacts(input: Partial<SiteContacts>): Promise<SiteContacts> {
  const cleaned = withDerivedPhones(input);
  await ensureSchema();
  if (hasDatabase()) {
    const pool = await getPool();
    await pool.query(
      `INSERT INTO site_contacts (id, data, updated_at)
       VALUES ('default', $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [JSON.stringify(cleaned)],
    );
  } else {
    memory.contacts = cleaned;
  }
  revalidateSite();
  return getSiteContacts();
}

export async function getLocaleContent(locale: Locale): Promise<Partial<Messages>> {
  await ensureSchema();
  if (hasDatabase()) {
    const pool = await getPool();
    const result = await pool.query(
      `SELECT section, data FROM site_content WHERE locale = $1`,
      [locale],
    );
    const partial: Record<string, unknown> = {};
    for (const row of result.rows) {
      partial[String(row.section)] = row.data;
    }
    return partial as Partial<Messages>;
  }
  return memory.content[locale] || {};
}

export async function getMessages(locale: Locale): Promise<Messages> {
  const base = messages[locale];
  const override = await getLocaleContent(locale);
  return deepMerge(base, override);
}

export async function getContentEditorPayload(locale: Locale) {
  const base = messages[locale];
  const saved = await getLocaleContent(locale);
  const merged = deepMerge(base, saved);
  const sections: Record<string, unknown> = {};
  for (const section of CONTENT_SECTIONS) {
    sections[section] = pickSection(merged, section);
  }
  return { locale, sections, sectionKeys: CONTENT_SECTIONS };
}

export async function saveLocaleSection(
  locale: Locale,
  section: ContentSection,
  data: unknown,
): Promise<void> {
  if (!CONTENT_SECTIONS.includes(section)) {
    throw new Error("invalid_section");
  }
  if (!locales.includes(locale)) {
    throw new Error("invalid_locale");
  }

  await ensureSchema();
  if (hasDatabase()) {
    const pool = await getPool();
    await pool.query(
      `INSERT INTO site_content (locale, section, data, updated_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (locale, section)
       DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [locale, section, JSON.stringify(data ?? {})],
    );
  } else {
    memory.content[locale] = {
      ...(memory.content[locale] || {}),
      [section]: data,
    } as Partial<Messages>;
  }
  revalidateSite();
}

export async function resetLocaleSection(locale: Locale, section: ContentSection) {
  await ensureSchema();
  if (hasDatabase()) {
    const pool = await getPool();
    await pool.query(`DELETE FROM site_content WHERE locale = $1 AND section = $2`, [
      locale,
      section,
    ]);
  } else if (memory.content[locale]) {
    delete (memory.content[locale] as Record<string, unknown>)[section];
  }
  revalidateSite();
}

function revalidateSite() {
  try {
    revalidatePath("/", "layout");
    for (const locale of locales) {
      revalidatePath(`/${locale}`, "layout");
    }
  } catch {
    // revalidatePath may be unavailable outside a request context
  }
}

export { CONTENT_SECTIONS };
