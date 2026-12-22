import "server-only";
import { desc, eq } from "drizzle-orm";
import type { Share } from "@/lib/balances";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { User } from "./auth";
import type { Db } from "./db";
import type { Ledger } from "./ledgers";
import { activity } from "./schema";

export type Activity = { id: string; actor: string | null; userId: string | null; summary: string; createdAt: Date };

const SHOWN = 200;

/** Writes down a change, in the same transaction that makes it. Without a user, the application did it. */
export function note(tx: Db, user: User | null, ledgerId: string, summary: string): Promise<void> {
  return noteAll(tx, user, [ledgerId], summary);
}

export async function noteAll(tx: Db, user: User | null, ledgerIds: string[], summary: string): Promise<void> {
  if (ledgerIds.length === 0) return;
  await tx.insert(activity).values(ledgerIds.map((ledgerId) => ({ ledgerId, summary, actor: user?.name ?? null, userId: user?.id ?? null })));
}

/** Only ask for a ledger that the reader can see. */
export function activityOf(db: Db, ledgerId: string): Promise<Activity[]> {
  return db.select({ id: activity.id, actor: activity.actor, userId: activity.userId, summary: activity.summary, createdAt: activity.createdAt })
    .from(activity).where(eq(activity.ledgerId, ledgerId)).orderBy(desc(activity.createdAt)).limit(SHOWN);
}

type Item = { title: string; amount: number; payerId: string; spentOn?: string; shares: Pick<Share, "memberId">[] };

export const nameOf = (ledger: Ledger, id: string) => ledger.members.find((m) => m.id === id)?.name ?? "alguien";
const namesOf = (ledger: Ledger, item: Item) =>
  new Intl.ListFormat("es").format(ledger.members.filter((m) => item.shares.some((s) => s.memberId === m.id)).map((m) => m.name));

/** Enough to write the expense again if it was deleted by mistake. */
export const describeExpense = (ledger: Ledger, item: Item & { spentOn: string }) =>
  `el gasto «${item.title}» de ${formatMoney(item.amount)}, que pagó ${nameOf(ledger, item.payerId)} el ${formatDate(item.spentOn)} para ${namesOf(ledger, item)}`;

export function describeChanges(ledger: Ledger, old: Item, now: Item): string[] {
  const changes: string[] = [];
  if (old.title !== now.title) changes.push(`ahora se llama «${now.title}»`);
  if (old.amount !== now.amount) changes.push(`el valor pasó de ${formatMoney(old.amount)} a ${formatMoney(now.amount)}`);
  if (old.payerId !== now.payerId) changes.push(`quien paga pasó de ${nameOf(ledger, old.payerId)} a ${nameOf(ledger, now.payerId)}`);
  if (old.spentOn && now.spentOn && old.spentOn !== now.spentOn) changes.push(`la fecha pasó del ${formatDate(old.spentOn)} al ${formatDate(now.spentOn)}`);
  if (namesOf(ledger, old) !== namesOf(ledger, now)) changes.push(`antes participaban ${namesOf(ledger, old)} y ahora ${namesOf(ledger, now)}`);
  return changes;
}
