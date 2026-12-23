import "server-only";
import { createWriteStream, openAsBlob } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import { finished } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { AwsClient } from "aws4fetch";
import { desc, eq, lt, sql } from "drizzle-orm";
import type { Db } from "./db";
import { backups } from "./schema";

/** In the order that they can be put back, since each one points at others before it. */
export const TABLES = [
  "users", "payment_methods", "groups", "group_members", "ledgers", "members", "recurring", "recurring_members", "expenses", "expense_shares", "receipts",
  "payments", "transfer_receipts", "group_settlements", "adjustments", "group_payments", "activity",
];
/** Open sessions, links sent by email and counters: nobody misses them, and a copy should not hold them. */
export const NOT_COPIED = ["sessions", "email_tokens", "attempts", "backups"];

const HOUR = 60 * 60 * 1000;
const EVERY = 23 * HOUR;
const KEPT_DAYS = 30;
/** Receipts weigh up to 3 MB, so few rows are held in memory at once. */
const AT_ONCE = 5;

type Bucket = { client: AwsClient; url: string };

function findBucket(): Bucket | null {
  const { BACKUP_BUCKET: name, BACKUP_ENDPOINT: endpoint, BACKUP_ACCESS_KEY_ID: accessKeyId, BACKUP_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  if (!name || !endpoint || !accessKeyId || !secretAccessKey) return null;
  const region = process.env.BACKUP_REGION || "auto";
  const { protocol, host } = new URL(endpoint);
  // Railway's buckets are at their own subdomain. Other servers, such as the one for tests, use a folder.
  const url = process.env.BACKUP_PATH_STYLE === "1" ? `${protocol}//${host}/${name}` : `${protocol}//${name}.${host}`;
  return { client: new AwsClient({ accessKeyId, secretAccessKey, region, service: "s3" }), url };
}

/** Writes one line per row: the table, a tab and the row in JSON. All of it is read from a single moment. */
export async function dump(db: Db, write: (lines: string) => Promise<void>): Promise<void> {
  await db.transaction(async (tx) => {
    for (const table of TABLES) {
      await tx.execute(sql.raw(`declare copied cursor for select to_jsonb(t)::text as row from "${table}" t`));
      for (;;) {
        const { rows } = (await tx.execute(sql.raw(`fetch ${AT_ONCE} from copied`))) as unknown as { rows: { row: string }[] };
        if (rows.length === 0) break;
        await write(rows.map(({ row }) => `${table}\t${row}\n`).join(""));
      }
      await tx.execute(sql.raw("close copied"));
    }
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

async function request({ client, url }: Bucket, method: string, key: string, body?: Blob): Promise<void> {
  const response = await client.fetch(`${url}/${key}`, { method, body });
  if (!response.ok) throw new Error(`The bucket answered ${response.status} to ${method}: ${(await response.text()).slice(0, 300)}`);
}

async function backUp(db: Db, bucket: Bucket): Promise<void> {
  const folder = await mkdtemp(path.join(tmpdir(), "quitt-"));
  try {
    const file = path.join(folder, "copy");
    const gzip = createGzip();
    const saved = finished(gzip.pipe(createWriteStream(file)));
    await dump(db, async (lines) => { if (!gzip.write(lines)) await once(gzip, "drain"); });
    gzip.end();
    await saved;
    const key = `quitt-${new Date().toISOString().replace(/[:.]/g, "-")}.gz`;
    await request(bucket, "PUT", key, await openAsBlob(file));
    await db.insert(backups).values({ key });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  const old = await db.select().from(backups).where(lt(backups.createdAt, new Date(Date.now() - KEPT_DAYS * 24 * HOUR)));
  for (const { key } of old) {
    await request(bucket, "DELETE", key);
    await db.delete(backups).where(eq(backups.key, key));
  }
}

/** Makes a copy if there is a bucket and the last one is a day old. Returns whether it made one. */
export async function backUpIfDue(db: Db): Promise<boolean> {
  const bucket = findBucket();
  if (!bucket) return false;
  const [last] = await db.select().from(backups).orderBy(desc(backups.createdAt)).limit(1);
  if (last && Date.now() - last.createdAt.getTime() < EVERY) return false;
  await backUp(db, bucket);
  return true;
}

/** Checks when the server starts and then every hour, because a server that sleeps cannot keep a fixed time. */
export function scheduleBackups(getDb: () => Promise<Db>): void {
  if (!findBucket()) return;
  const check = () => getDb().then(backUpIfDue)
    .then((made) => { if (made) console.log("Copia de seguridad guardada."); })
    .catch((error) => console.error("No se pudo guardar la copia de seguridad:", error));
  setTimeout(check, 30_000);
  setInterval(check, HOUR);
}
