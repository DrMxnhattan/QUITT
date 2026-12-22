import "server-only";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import type { PaymentType } from "@/lib/payment-types";
import type { User } from "./auth";
import type { Db } from "./db";
import { paymentMethods, users } from "./schema";

export type PaymentMethod = { id: string; type: string; detail: string; preferred: boolean };

const MAX_METHODS = 15;

/** Payment details are private: ask only for the user's own, or for those of someone the user has to pay. */
export async function methodsOf(db: Db, userIds: string[]): Promise<Map<string, PaymentMethod[]>> {
  const result = new Map(userIds.map((id) => [id, [] as PaymentMethod[]]));
  if (userIds.length === 0) return result;
  const rows = await db.select().from(paymentMethods).where(inArray(paymentMethods.userId, userIds))
    .orderBy(desc(paymentMethods.preferred), asc(paymentMethods.createdAt));
  for (const { id, type, detail, preferred, userId } of rows) result.get(userId)!.push({ id, type, detail, preferred });
  return result;
}

/** One change at a time per user, so that exactly one method stays preferred. */
function change(db: Db, user: User, run: (tx: Db) => Promise<void>): Promise<void> {
  return db.transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for("update");
    await run(tx);
  });
}

export async function addMethod(db: Db, user: User, input: { type: PaymentType; detail: string }): Promise<void> {
  await change(db, user, async (tx) => {
    const [existing] = await tx.select({ n: count() }).from(paymentMethods).where(eq(paymentMethods.userId, user.id));
    const n = existing?.n ?? 0;
    if (n >= MAX_METHODS) throw new UserError(`Puedes guardar máximo ${MAX_METHODS} opciones de pago.`);
    await tx.insert(paymentMethods).values({ ...input, userId: user.id, preferred: n === 0 });
  });
}

export async function preferMethod(db: Db, user: User, methodId: string): Promise<void> {
  await change(db, user, async (tx) => {
    const mine = eq(paymentMethods.userId, user.id);
    const [method] = await tx.select().from(paymentMethods).where(and(mine, eq(paymentMethods.id, methodId)));
    if (!method) return;
    await tx.update(paymentMethods).set({ preferred: false }).where(mine);
    await tx.update(paymentMethods).set({ preferred: true }).where(eq(paymentMethods.id, methodId));
  });
}

export async function deleteMethod(db: Db, user: User, methodId: string): Promise<void> {
  await change(db, user, async (tx) => {
    const mine = eq(paymentMethods.userId, user.id);
    const [gone] = await tx.delete(paymentMethods).where(and(mine, eq(paymentMethods.id, methodId))).returning();
    if (!gone?.preferred) return;
    const [next] = await tx.select().from(paymentMethods).where(mine).orderBy(asc(paymentMethods.createdAt)).limit(1);
    if (next) await tx.update(paymentMethods).set({ preferred: true }).where(eq(paymentMethods.id, next.id));
  });
}
