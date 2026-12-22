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
  const pool = new Pool({ connectionString: url });
  // The server can close idle connections, for example when it restarts. Without a listener, that ends this process.
  pool.on("error", (error) => console.error("Se cerró una conexión con la base de datos:", error.message));
  return drizzle(pool, { schema });
}

// Kept on globalThis because development reloads this module, and a local folder allows one connection.
const shared = globalThis as typeof globalThis & { quittDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!shared.quittDb) {
    const url = process.env.DATABASE_URL;
    shared.quittDb = url
      ? openServerDb(url)
      : openLocalDb(process.env.LOCAL_DB_DIR ?? path.join(process.cwd(), ".data", "db"));
    shared.quittDb.catch(() => { shared.quittDb = undefined; });
  }
  return shared.quittDb;
}
