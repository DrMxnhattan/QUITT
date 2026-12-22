import "server-only";
import { and, asc, desc, eq, exists, inArray, max, or, sql } from "drizzle-orm";
import { computeBalances, planTransfers, splitEqually, type Share, type Transfer } from "@/lib/balances";
import { UserError } from "@/lib/errors";
import type { User } from "./auth";
import type { Db } from "./db";
import { expenseShares, expenses, ledgers, members, payments } from "./schema";

export type Member = { id: string; name: string; userId: string | null };
export type Expense = { id: string; title: string; amount: number; payerId: string; spentOn: string; shares: Share[] };
export type Payment = Transfer & { id: string };
export type Ledger = {
  id: string; name: string; ownerId: string;
  members: Member[]; expenses: Expense[]; payments: Payment[];
  balances: Record<string, number>;
  /** Transfers still needed for everybody to reach zero. */
  plan: Transfer[];
};
export type ExpenseInput = { title: string; amount: number; payerId: string; participantIds: string[]; spentOn: string };

const NOT_FOUND = "No encontramos esa cuenta.";

/** Only the owner and people whose name is linked to their user can see or change a ledger. */
const visibleTo = (db: Db, userId: string) => or(
  eq(ledgers.ownerId, userId),
  exists(db.select({ one: sql`1` }).from(members).where(and(eq(members.ledgerId, ledgers.id), eq(members.userId, userId)))),
);

async function load(db: Db, rows: { id: string; name: string; ownerId: string }[]): Promise<Ledger[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const people = await db.select().from(members).where(inArray(members.ledgerId, ids)).orderBy(asc(members.position));
  const spent = await db.select().from(expenses).where(inArray(expenses.ledgerId, ids))
    .orderBy(desc(expenses.spentOn), desc(expenses.createdAt));
  const shares = await db.select({ expenseId: expenseShares.expenseId, memberId: expenseShares.memberId, amount: expenseShares.amount })
    .from(expenseShares).innerJoin(expenses, eq(expenses.id, expenseShares.expenseId)).where(inArray(expenses.ledgerId, ids));
  const paid = await db.select().from(payments).where(inArray(payments.ledgerId, ids)).orderBy(desc(payments.createdAt));

  const sharesByExpense = Map.groupBy(shares, (share) => share.expenseId);
  return rows.map(({ id, name, ownerId }) => {
    const own = {
      members: people.filter((p) => p.ledgerId === id).map((p) => ({ id: p.id, name: p.name, userId: p.userId })),
      expenses: spent.filter((e) => e.ledgerId === id).map((e) => ({
        id: e.id, title: e.title, amount: e.amount, payerId: e.payerId, spentOn: e.spentOn,
        shares: (sharesByExpense.get(e.id) ?? []).map((s) => ({ memberId: s.memberId, amount: s.amount })),
      })),
      payments: paid.filter((p) => p.ledgerId === id).map((p) => ({ id: p.id, from: p.fromId, to: p.toId, amount: p.amount })),
    };
    const balances = computeBalances({ memberIds: own.members.map((m) => m.id), ...own });
    return { id, name, ownerId, ...own, balances: Object.fromEntries(balances), plan: planTransfers(balances) };
  });
}

export async function listLedgers(db: Db, user: User): Promise<Ledger[]> {
  return load(db, await db.select().from(ledgers).where(visibleTo(db, user.id)).orderBy(desc(ledgers.createdAt)));
}

export async function getLedger(db: Db, user: User, ledgerId: string): Promise<Ledger | null> {
  const rows = await db.select().from(ledgers).where(and(eq(ledgers.id, ledgerId), visibleTo(db, user.id)));
  return (await load(db, rows))[0] ?? null;
}

/** Runs one change at a time per ledger, after checking that the user may make it. */
function change<T>(db: Db, user: User, ledgerId: string, run: (tx: Db, ledger: Ledger) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.select({ id: ledgers.id }).from(ledgers).where(eq(ledgers.id, ledgerId)).for("update");
    const ledger = await getLedger(tx, user, ledgerId);
    if (!ledger) throw new UserError(NOT_FOUND);
    return run(tx, ledger);
  });
}

function onlyOwner(ledger: Ledger, user: User): void {
  if (ledger.ownerId !== user.id) throw new UserError("Solo quien creó la cuenta puede hacer este cambio.");
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export async function createLedger(db: Db, user: User, input: { name: string; people: string[] }): Promise<string> {
  const names = [user.name];
  for (const name of input.people) if (!names.some((n) => sameName(n, name))) names.push(name);
  return db.transaction(async (tx) => {
    const [ledger] = await tx.insert(ledgers).values({ name: input.name, ownerId: user.id }).returning({ id: ledgers.id });
    const ledgerId = ledger!.id;
    await tx.insert(members).values(names.map((name, position) => ({ ledgerId, name, position, userId: position === 0 ? user.id : null })));
    return ledgerId;
  });
}

export async function renameLedger(db: Db, user: User, ledgerId: string, name: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    onlyOwner(ledger, user);
    await tx.update(ledgers).set({ name }).where(eq(ledgers.id, ledgerId));
  });
}

export async function deleteLedger(db: Db, user: User, ledgerId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    onlyOwner(ledger, user);
    // Expenses and payments point at members, so they go first.
    await tx.delete(payments).where(eq(payments.ledgerId, ledgerId));
    await tx.delete(expenses).where(eq(expenses.ledgerId, ledgerId));
    await tx.delete(ledgers).where(eq(ledgers.id, ledgerId));
  });
}

export async function addMember(db: Db, user: User, ledgerId: string, name: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    if (ledger.members.some((m) => sameName(m.name, name))) throw new UserError(`${name} ya está en la lista.`);
    const [last] = await tx.select({ position: max(members.position) }).from(members).where(eq(members.ledgerId, ledgerId));
    await tx.insert(members).values({ ledgerId, name, position: (last?.position ?? -1) + 1 });
  });
}

export async function renameMember(db: Db, user: User, ledgerId: string, memberId: string, name: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    requireMembers(ledger, [memberId]);
    if (ledger.members.some((m) => m.id !== memberId && sameName(m.name, name))) throw new UserError(`${name} ya está en la lista.`);
    await tx.update(members).set({ name }).where(eq(members.id, memberId));
  });
}

export async function removeMember(db: Db, user: User, ledgerId: string, memberId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    requireMembers(ledger, [memberId]);
    if (ledger.members.find((m) => m.id === memberId)?.userId === ledger.ownerId) {
      throw new UserError("No se puede quitar a quien creó la cuenta.");
    }
    const used = ledger.expenses.some((e) => e.payerId === memberId || e.shares.some((s) => s.memberId === memberId))
      || ledger.payments.some((p) => p.from === memberId || p.to === memberId);
    if (used) throw new UserError("Esta persona ya tiene gastos o pagos. Quítala de ellos primero.");
    await tx.delete(members).where(eq(members.id, memberId));
  });
}

function requireMembers(ledger: Ledger, ids: string[]): void {
  if (!ids.every((id) => ledger.members.some((m) => m.id === id))) throw new UserError("Esa persona no está en la cuenta.");
}

/** Keeps the ledger's own order, so the leftover pesos of a split always go to the same people. */
function sharesFor(ledger: Ledger, input: ExpenseInput): Share[] {
  requireMembers(ledger, [input.payerId, ...input.participantIds]);
  const participants = ledger.members.map((m) => m.id).filter((id) => input.participantIds.includes(id));
  if (participants.length === 0) throw new UserError("Elige al menos una persona que haya participado.");
  return splitEqually(input.amount, participants);
}

export async function addExpense(db: Db, user: User, ledgerId: string, input: ExpenseInput): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const shares = sharesFor(ledger, input);
    const { title, amount, payerId, spentOn } = input;
    const [row] = await tx.insert(expenses).values({ ledgerId, title, amount, payerId, spentOn }).returning({ id: expenses.id });
    await tx.insert(expenseShares).values(shares.map((share) => ({ ...share, expenseId: row!.id })));
  });
}

export async function updateExpense(db: Db, user: User, ledgerId: string, expenseId: string, input: ExpenseInput): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    if (!ledger.expenses.some((e) => e.id === expenseId)) throw new UserError("Ese gasto ya no existe.");
    const shares = sharesFor(ledger, input);
    const { title, amount, payerId, spentOn } = input;
    await tx.update(expenses).set({ title, amount, payerId, spentOn }).where(eq(expenses.id, expenseId));
    await tx.delete(expenseShares).where(eq(expenseShares.expenseId, expenseId));
    await tx.insert(expenseShares).values(shares.map((share) => ({ ...share, expenseId })));
  });
}

export async function deleteExpense(db: Db, user: User, ledgerId: string, expenseId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx) => {
    await tx.delete(expenses).where(and(eq(expenses.id, expenseId), eq(expenses.ledgerId, ledgerId)));
  });
}

/** Records a transfer only while the plan still asks for it, so a double tap or an old page pays nothing twice. */
export async function markPaid(db: Db, user: User, ledgerId: string, transfer: Transfer): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const { from, to, amount } = transfer;
    if (!ledger.plan.some((t) => t.from === from && t.to === to && t.amount === amount)) {
      throw new UserError("Los saldos cambiaron. Revisa de nuevo las transferencias.");
    }
    await tx.insert(payments).values({ ledgerId, fromId: from, toId: to, amount });
  });
}

export async function undoPayment(db: Db, user: User, ledgerId: string, paymentId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx) => {
    await tx.delete(payments).where(and(eq(payments.id, paymentId), eq(payments.ledgerId, ledgerId)));
  });
}
