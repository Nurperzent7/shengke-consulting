type PgPool = import("pg").Pool;

const globalForPg = globalThis as typeof globalThis & {
  __shengkePgPool?: PgPool;
};

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export async function getPool(): Promise<PgPool> {
  if (!hasDatabase()) {
    throw new Error("DATABASE_URL is not configured");
  }

  if (!globalForPg.__shengkePgPool) {
    const { default: pg } = await import("pg");
    const disableSsl = process.env.PGSSLMODE === "disable";
    globalForPg.__shengkePgPool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      // Always encrypt lead/content PII unless explicitly disabled for local Postgres.
      ssl: disableSsl ? false : { rejectUnauthorized: false },
    });
  }

  return globalForPg.__shengkePgPool;
}
