import { randomUUID } from "crypto";

export type LeadStatus = "new" | "contacted" | "done" | "spam";

export type LeadRecord = {
  id: string;
  type: string;
  name: string;
  phone: string;
  email?: string;
  company?: string;
  topic?: string;
  date?: string;
  time?: string;
  format?: string;
  locale?: string;
  status: LeadStatus;
  createdAt: string;
};

type LeadInput = {
  type: string;
  name: string;
  phone: string;
  email?: string;
  company?: string;
  topic?: string;
  date?: string;
  time?: string;
  format?: string;
  locale?: string;
};

const MAX_LEADS = 500;
const memoryLeads: LeadRecord[] = [];
let schemaReady: Promise<void> | null = null;

function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

async function getPool() {
  const { default: pg } = await import("pg");
  const globalForPg = globalThis as typeof globalThis & {
    __shengkePgPool?: import("pg").Pool;
  };
  if (!globalForPg.__shengkePgPool) {
    globalForPg.__shengkePgPool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      ssl: process.env.PGSSLMODE === "disable" ? false : undefined,
    });
  }
  return globalForPg.__shengkePgPool;
}

async function ensureSchema() {
  if (!hasDatabase()) return;
  if (!schemaReady) {
    schemaReady = (async () => {
      const pool = await getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS leads (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL DEFAULT 'consultation',
          name TEXT NOT NULL,
          phone TEXT NOT NULL,
          email TEXT,
          company TEXT,
          topic TEXT,
          preferred_date TEXT,
          preferred_time TEXT,
          format TEXT,
          locale TEXT,
          status TEXT NOT NULL DEFAULT 'new',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS leads_created_at_idx ON leads (created_at DESC);
        CREATE INDEX IF NOT EXISTS leads_status_idx ON leads (status);
      `);
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;
}

function mapRow(row: Record<string, unknown>): LeadRecord {
  return {
    id: String(row.id),
    type: String(row.type || "consultation"),
    name: String(row.name || ""),
    phone: String(row.phone || ""),
    email: row.email ? String(row.email) : undefined,
    company: row.company ? String(row.company) : undefined,
    topic: row.topic ? String(row.topic) : undefined,
    date: row.preferred_date ? String(row.preferred_date) : undefined,
    time: row.preferred_time ? String(row.preferred_time) : undefined,
    format: row.format ? String(row.format) : undefined,
    locale: row.locale ? String(row.locale) : undefined,
    status: (String(row.status || "new") as LeadStatus) || "new",
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function storeLead(payload: LeadInput): Promise<LeadRecord> {
  const record: LeadRecord = {
    id: randomUUID(),
    type: payload.type || "consultation",
    name: payload.name,
    phone: payload.phone,
    email: payload.email,
    company: payload.company,
    topic: payload.topic,
    date: payload.date,
    time: payload.time,
    format: payload.format,
    locale: payload.locale,
    status: "new",
    createdAt: new Date().toISOString(),
  };

  if (hasDatabase()) {
    await ensureSchema();
    const pool = await getPool();
    await pool.query(
      `INSERT INTO leads (
        id, type, name, phone, email, company, topic,
        preferred_date, preferred_time, format, locale, status, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        record.id,
        record.type,
        record.name,
        record.phone,
        record.email ?? null,
        record.company ?? null,
        record.topic ?? null,
        record.date ?? null,
        record.time ?? null,
        record.format ?? null,
        record.locale ?? null,
        record.status,
        record.createdAt,
      ],
    );
  } else {
    memoryLeads.unshift(record);
    if (memoryLeads.length > MAX_LEADS) memoryLeads.length = MAX_LEADS;
  }

  console.info("[lead]", { type: record.type, id: record.id, createdAt: record.createdAt });
  return record;
}

export async function listLeads(options?: {
  status?: LeadStatus | "all";
  q?: string;
  limit?: number;
}): Promise<LeadRecord[]> {
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 500);
  const status = options?.status && options.status !== "all" ? options.status : undefined;
  const q = options?.q?.trim().toLowerCase();

  if (hasDatabase()) {
    await ensureSchema();
    const pool = await getPool();
    const params: unknown[] = [];
    const where: string[] = [];

    if (status) {
      params.push(status);
      where.push(`status = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      where.push(
        `(LOWER(name) LIKE $${idx} OR LOWER(phone) LIKE $${idx} OR LOWER(COALESCE(email,'')) LIKE $${idx} OR LOWER(COALESCE(company,'')) LIKE $${idx} OR LOWER(COALESCE(topic,'')) LIKE $${idx})`,
      );
    }

    params.push(limit);
    const sql = `
      SELECT * FROM leads
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY created_at DESC
      LIMIT $${params.length}
    `;
    const result = await pool.query(sql, params);
    return result.rows.map((row) => mapRow(row as Record<string, unknown>));
  }

  let rows = [...memoryLeads];
  if (status) rows = rows.filter((item) => item.status === status);
  if (q) {
    rows = rows.filter((item) =>
      [item.name, item.phone, item.email, item.company, item.topic]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }
  return rows.slice(0, limit);
}

export async function updateLeadStatus(id: string, status: LeadStatus): Promise<LeadRecord | null> {
  if (hasDatabase()) {
    await ensureSchema();
    const pool = await getPool();
    const result = await pool.query(
      `UPDATE leads SET status = $2 WHERE id = $1 RETURNING *`,
      [id, status],
    );
    if (!result.rows[0]) return null;
    return mapRow(result.rows[0] as Record<string, unknown>);
  }

  const item = memoryLeads.find((lead) => lead.id === id);
  if (!item) return null;
  item.status = status;
  return item;
}

export async function deleteLead(id: string): Promise<boolean> {
  if (hasDatabase()) {
    await ensureSchema();
    const pool = await getPool();
    const result = await pool.query(`DELETE FROM leads WHERE id = $1`, [id]);
    return (result.rowCount ?? 0) > 0;
  }

  const index = memoryLeads.findIndex((lead) => lead.id === id);
  if (index < 0) return false;
  memoryLeads.splice(index, 1);
  return true;
}

export async function leadStats() {
  const leads = await listLeads({ limit: 500 });
  const today = new Date().toISOString().slice(0, 10);
  return {
    total: leads.length,
    newCount: leads.filter((item) => item.status === "new").length,
    today: leads.filter((item) => item.createdAt.slice(0, 10) === today).length,
    storage: hasDatabase() ? "postgres" : "memory",
  };
}
