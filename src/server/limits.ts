import "server-only";
import { and, count, eq, gt, inArray, lt } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import type { Db } from "./db";
import { attempts } from "./schema";

const MINUTE = 60 * 1000;
const LONGEST = 24 * 60;

export type Limit = { key: string; max: number; minutes: number };

/**
 * Notes an attempt under each key, or refuses it when one of them already had too many.
 * It counts after writing, so attempts that arrive together cannot all pass. Returns the notes, to take them back.
 */
export async function spend(db: Db, limits: Limit[], message: string): Promise<string[]> {
  const now = Date.now();
  await db.delete(attempts).where(lt(attempts.createdAt, new Date(now - LONGEST * MINUTE)));
  const rows = await db.insert(attempts).values(limits.map(({ key }) => ({ key }))).returning({ id: attempts.id });
  const ids = rows.map((row) => row.id);
  for (const { key, max, minutes } of limits) {
    const [found] = await db.select({ n: count() }).from(attempts)
      .where(and(eq(attempts.key, key), gt(attempts.createdAt, new Date(now - minutes * MINUTE))));
    if (found!.n <= max) continue;
    await giveBack(db, ids);
    throw new UserError(message);
  }
  return ids;
}

export async function giveBack(db: Db, ids: string[]): Promise<void> {
  await db.delete(attempts).where(inArray(attempts.id, ids));
}

export async function forget(db: Db, keys: string[]): Promise<void> {
  await db.delete(attempts).where(inArray(attempts.key, keys));
}
