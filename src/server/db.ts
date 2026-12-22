import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const migrationsFolder = path.join(process.cwd(), "drizzle");

/** PostgreSQL inside this process. Without a folder, the data lives only in memory. */
export async function openLocalDb(folder?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (folder) mkdirSync(folder, { recursive: true });
  const db = drizzle(folder ? new PGlite(folder) : new PGlite(), { schema });
  await migrate(db, { migrationsFolder });
  return db;
}

async function openServerDb(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  return drizzle(new Pool({ connectionString: url }), { schema });
}

// Kept on globalThis because development reloads this module, and a local folder allows one connection.
const shared = globalThis as typeof globalThis & { tricountDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!shared.tricountDb) {
    const url = process.env.DATABASE_URL;
    shared.tricountDb = url
      ? openServerDb(url)
      : openLocalDb(process.env.LOCAL_DB_DIR ?? path.join(process.cwd(), ".data", "db"));
    shared.tricountDb.catch(() => { shared.tricountDb = undefined; });
  }
  return shared.tricountDb;
}
