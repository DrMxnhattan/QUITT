import "server-only";
import { and, asc, desc, eq, exists, inArray, isNull, max, or, sql } from "drizzle-orm";
import { computeBalances, planTransfers, type Share, type Transfer } from "@/lib/balances";
import type { Frequency } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { sharesOf, splitFrom, type ExpenseShare, type Split, type SplitMode } from "@/lib/split";
import { describeChanges, describeExpense, nameOf, note } from "./activity";
import type { User } from "./auth";
import type { Db } from "./db";
import { keepInGroup, peopleOf } from "./group-people";
import type { ReceiptFile } from "./receipts";
import { adjustments, expenseShares, expenses, groupMembers, groupPayments, groups, ledgers, members, payments, receipts, recurring, recurringMembers, transferReceipts } from "./schema";

export type Member = { id: string; name: string; userId: string | null };
/** The file that shows a person's transfer. */
export type TransferReceipt = { id: string; memberId: string; name: string };
export type Expense = {
  id: string; title: string; amount: number; payerId: string; spentOn: string; split: SplitMode; shares: ExpenseShare[];
  /** The name of the attached file. */
  receipt: string | null;
  recurringId: string | null;
  transferReceipts: TransferReceipt[];
};
export type Recurring = {
  id: string; title: string; amount: number; payerId: string; frequency: Frequency; nextDue: string; reminders: boolean;
  split: SplitMode; shares: ExpenseShare[];
  /** What some people already gave the payer for the next charge. */
  advances: Share[];
  /** For the next charge. */
  transferReceipts: TransferReceipt[];
};
export type Payment = Transfer & {
  id: string;
  /** The expense whose part this paid. */
  expenseId?: string | null;
};
export type Ledger = {
  id: string; name: string; ownerId: string; groupId: string | null;
  /** Only for people who can change the ledger, and while the link works. */
  inviteCode: string | null;
  inviteExpiresAt: Date;
  /** False for people who see this ledger only because they are in another one of its group. */
  canEdit: boolean;
  members: Member[]; expenses: Expense[]; payments: Payment[]; recurring: Recurring[];
  balances: Record<string, number>;
  /** Transfers still needed for everybody to reach zero. */
  plan: Transfer[];
};
/** A new file, `null` to remove the one there is, or `undefined` to leave it as it is. */
export type ReceiptChange = ReceiptFile | null | undefined;
export type ExpenseInput = { title: string; amount: number; payerId: string; spentOn: string } & Split;

const NOT_FOUND = "No encontramos ese quitt.";

/** The owner, and people whose name is linked to their user. */
const takesPart = (db: Db, userId: string) => or(
  eq(ledgers.ownerId, userId),
  exists(db.select({ one: sql`1` }).from(members).where(and(eq(members.ledgerId, ledgers.id), eq(members.userId, userId)))),
)!;

/** The groups that a user made, or takes part in directly or through any of their ledgers. */
export const groupVisibleTo = (db: Db, userId: string) => or(
  eq(groups.ownerId, userId),
  inArray(groups.id, db.select({ id: sql<string>`${ledgers.groupId}` }).from(ledgers).where(takesPart(db, userId))),
  inArray(groups.id, db.select({ id: groupMembers.groupId }).from(groupMembers).where(eq(groupMembers.userId, userId))),
)!;

/** A group is settled as a whole, so whoever takes part in it can see all of its ledgers. */
const visibleTo = (db: Db, userId: string) => or(
  takesPart(db, userId),
  inArray(ledgers.groupId, db.select({ id: groups.id }).from(groups).where(groupVisibleTo(db, userId))),
)!;

async function load(db: Db, user: User, rows: (typeof ledgers.$inferSelect)[]): Promise<Ledger[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const people = await db.select().from(members).where(inArray(members.ledgerId, ids)).orderBy(asc(members.position));
  const spent = await db.select().from(expenses).where(inArray(expenses.ledgerId, ids))
    .orderBy(desc(expenses.spentOn), desc(expenses.createdAt));
  const shares = await db.select({ expenseId: expenseShares.expenseId, memberId: expenseShares.memberId, amount: expenseShares.amount, parts: expenseShares.parts })
    .from(expenseShares).innerJoin(expenses, eq(expenses.id, expenseShares.expenseId)).where(inArray(expenses.ledgerId, ids));
  const paid = await db.select().from(payments).where(inArray(payments.ledgerId, ids)).orderBy(desc(payments.createdAt));

  const repeats = await db.select().from(recurring).where(inArray(recurring.ledgerId, ids)).orderBy(asc(recurring.nextDue), asc(recurring.createdAt));
  const repeatMembers = await db.select({ recurringId: recurringMembers.recurringId, memberId: recurringMembers.memberId, value: recurringMembers.value, advance: recurringMembers.advance })
    .from(recurringMembers).innerJoin(recurring, eq(recurring.id, recurringMembers.recurringId))
    .innerJoin(members, eq(members.id, recurringMembers.memberId)).where(inArray(recurring.ledgerId, ids)).orderBy(asc(members.position));
  const files = new Map((await db.select({ expenseId: receipts.expenseId, name: receipts.name })
    .from(receipts).innerJoin(expenses, eq(expenses.id, receipts.expenseId)).where(inArray(expenses.ledgerId, ids)))
    .map((file) => [file.expenseId, file.name]));
  const proofs = await db.select({ id: transferReceipts.id, memberId: transferReceipts.memberId, name: transferReceipts.name, expenseId: transferReceipts.expenseId, recurringId: transferReceipts.recurringId })
    .from(transferReceipts).innerJoin(members, eq(members.id, transferReceipts.memberId)).where(inArray(members.ledgerId, ids));
  const proofsOf = Map.groupBy(proofs.map(({ id, memberId, name, expenseId, recurringId }) => ({ of: expenseId ?? recurringId, file: { id, memberId, name } })), (p) => p.of);
  const transfersOf = (id: string) => (proofsOf.get(id) ?? []).map((p) => p.file);
  const adjusted = await db.select().from(adjustments).where(inArray(adjustments.ledgerId, ids));

  const sharesByExpense = Map.groupBy(shares, (share) => share.expenseId);
  return rows.map(({ id, name, ownerId, groupId, inviteCode, inviteExpiresAt }) => {
    const own = {
      members: people.filter((p) => p.ledgerId === id).map((p) => ({ id: p.id, name: p.name, userId: p.userId })),
      expenses: spent.filter((e) => e.ledgerId === id).map((e) => ({
        id: e.id, title: e.title, amount: e.amount, payerId: e.payerId, spentOn: e.spentOn, split: e.split, receipt: files.get(e.id) ?? null, recurringId: e.recurringId, transferReceipts: transfersOf(e.id),
        shares: (sharesByExpense.get(e.id) ?? []).map((s) => ({ memberId: s.memberId, amount: s.amount, parts: s.parts })),
      })),
      payments: paid.filter((p) => p.ledgerId === id).map((p) => ({ id: p.id, from: p.fromId, to: p.toId, amount: p.amount, expenseId: p.expenseId })),
      recurring: repeats.filter((r) => r.ledgerId === id).map((r) => {
        const people = repeatMembers.filter((m) => m.recurringId === r.id);
        return {
          id: r.id, title: r.title, amount: r.amount, payerId: r.payerId, frequency: r.frequency, nextDue: r.nextDue, reminders: r.reminders,
          split: r.split, shares: sharesOf(r.amount, people.map((m) => m.memberId), splitFrom(r.split, people)),
          advances: people.flatMap((m) => (m.advance === null ? [] : [{ memberId: m.memberId, amount: m.advance }])),
          transferReceipts: transfersOf(r.id),
        };
      }),
    };
    const balances = computeBalances({ memberIds: own.members.map((m) => m.id), ...own, adjustments: adjusted.filter((a) => a.ledgerId === id) });
    const canEdit = ownerId === user.id || own.members.some((m) => m.userId === user.id);
    return { id, name, ownerId, groupId, inviteCode: canEdit && inviteExpiresAt > new Date() ? inviteCode : null, inviteExpiresAt, canEdit, ...own, balances: Object.fromEntries(balances), plan: planTransfers(balances) };
  });
}

export async function listLedgers(db: Db, user: User): Promise<Ledger[]> {
  return load(db, user, await db.select().from(ledgers).where(visibleTo(db, user.id)).orderBy(desc(ledgers.createdAt)));
}

export async function getLedger(db: Db, user: User, ledgerId: string): Promise<Ledger | null> {
  const rows = await db.select().from(ledgers).where(and(eq(ledgers.id, ledgerId), visibleTo(db, user.id)));
  return (await load(db, user, rows))[0] ?? null;
}

/** Like `change`, for one that can take people out of a ledger: they stay in its group. */
function changePeople(db: Db, user: User, ledgerId: string, run: (tx: Db, ledger: Ledger) => Promise<void>): Promise<void> {
  return db.transaction(async (tx) => {
    const groupId = (await getLedger(tx, user, ledgerId))?.groupId;
    if (groupId) await lockGroup(tx, user, groupId);
    await change(tx, user, ledgerId, async (inner, ledger) => {
      if (ledger.groupId !== (groupId ?? null)) throw new UserError("El quitt cambió de grupo. Recarga la página.");
      await run(inner, ledger);
    });
  });
}

/** Runs one change at a time per ledger, after checking that the user may make it. */
export function change<T>(db: Db, user: User, ledgerId: string, run: (tx: Db, ledger: Ledger) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.select({ id: ledgers.id }).from(ledgers).where(eq(ledgers.id, ledgerId)).for("update");
    const ledger = await getLedger(tx, user, ledgerId);
    if (!ledger) throw new UserError(NOT_FOUND);
    if (!ledger.canEdit) throw new UserError("Solo quienes participan en este quitt pueden cambiarlo.");
    return run(tx, ledger);
  });
}

export function onlyOwner(owned: { ownerId: string }, user: User, what = "el quitt"): void {
  if (owned.ownerId !== user.id) throw new UserError(`Solo quien creó ${what} puede hacer este cambio.`);
}

export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Transfers of a group that is not settled yet. */
export function openGroupPayments(db: Db, groupId: string) {
  return db.select().from(groupPayments)
    .where(and(eq(groupPayments.groupId, groupId), isNull(groupPayments.settlementId))).orderBy(desc(groupPayments.createdAt));
}

/** Holds a group still while a change that depends on all of it runs. Groups are always locked before ledgers. */
export async function lockGroup(tx: Db, user: User, groupId: string): Promise<typeof groups.$inferSelect> {
  const [group] = await tx.select().from(groups).where(eq(groups.id, groupId)).for("update");
  const [visible] = await tx.select({ id: groups.id }).from(groups).where(and(eq(groups.id, groupId), groupVisibleTo(tx, user.id)));
  if (!group || !visible) throw new UserError("No encontramos ese grupo.");
  return group;
}

/** A ledger that is part of a group's transfers cannot leave: undoing them would need it. */
async function requireNoGroupHistory(tx: Db, ledger: Ledger): Promise<void> {
  const settled = await tx.select({ id: adjustments.id }).from(adjustments)
    .where(and(eq(adjustments.ledgerId, ledger.id), sql`${adjustments.settlementId} is not null`)).limit(1);
  const open = ledger.groupId ? await openGroupPayments(tx, ledger.groupId) : [];
  if (settled.length || open.length) throw new UserError("Este quitt ya tiene pagos hechos con el grupo. Deshazlos primero.");
}

/**
 * Inside a group the same name is the same person. Once a name is linked to a user in one ledger,
 * this links it in the others and in the group itself, unless two users share it or the user is already in that ledger.
 */
export async function linkNamesInGroup(tx: Db, groupId: string): Promise<void> {
  const inLedgers = await tx.select({ id: members.id, ledgerId: members.ledgerId, name: members.name, userId: members.userId })
    .from(members).innerJoin(ledgers, eq(ledgers.id, members.ledgerId)).where(eq(ledgers.groupId, groupId));
  const roster = await tx.select({ id: groupMembers.id, name: groupMembers.name, userId: groupMembers.userId })
    .from(groupMembers).where(eq(groupMembers.groupId, groupId));
  const rows = [...inLedgers, ...roster.map((row) => ({ ...row, ledgerId: null }))];
  for (const row of rows) {
    if (row.userId) continue;
    const found = new Set(rows.filter((r) => r.userId && sameName(r.name, row.name)).map((r) => r.userId!));
    const [userId] = found;
    if (found.size !== 1 || !userId || rows.some((r) => r.ledgerId === row.ledgerId && r.userId === userId)) continue;
    const table = row.ledgerId ? members : groupMembers;
    await tx.update(table).set({ userId }).where(and(eq(table.id, row.id), isNull(table.userId)));
    row.userId = userId;
  }
}

/** Puts a ledger in a group, or takes it out with `null`. */
export async function moveLedger(db: Db, user: User, ledgerId: string, groupId: string | null): Promise<void> {
  await db.transaction(async (tx) => {
    if (groupId) await lockGroup(tx, user, groupId);
    await change(tx, user, ledgerId, async (inner, ledger) => {
      onlyOwner(ledger, user);
      if (ledger.groupId === groupId) return;
      await requireNoGroupHistory(inner, ledger);
      await inner.update(ledgers).set({ groupId }).where(eq(ledgers.id, ledgerId));
      await note(inner, user, ledgerId, groupId ? "pasó el quitt a otro grupo" : "sacó el quitt de su grupo");
      if (groupId) await linkNamesInGroup(inner, groupId);
    });
  });
}

/** `people` are new names. `groupPeople` are the keys of whoever takes part from the group. */
export type LedgerInput = { name: string; people: string[]; groupId?: string | null; groupPeople?: string[] };

export async function createLedger(db: Db, user: User, input: LedgerInput): Promise<string> {
  return db.transaction(async (tx) => {
    const groupId = input.groupId ?? null;
    if (groupId) await lockGroup(tx, user, groupId);
    const inGroup = groupId ? await peopleOf(tx, groupId) : [];
    const me = inGroup.find((p) => p.userId === user.id);
    const people: { name: string; userId: string | null }[] = [{ name: me?.name ?? user.name, userId: user.id }];
    for (const key of new Set(input.groupPeople)) {
      const person = inGroup.find((p) => p.key === key);
      if (!person) throw new UserError("Las personas del grupo cambiaron. Recarga la página.");
      if (person === me) continue;
      if (people.some((p) => sameName(p.name, person.name))) throw new UserError(`En el grupo hay dos personas que se llaman ${person.name}. Deja solo una y agrega a la otra después, con otro nombre.`);
      people.push({ name: person.name, userId: person.userId });
    }
    for (const name of input.people) if (!people.some((p) => sameName(p.name, name))) people.push({ name, userId: null });
    const [ledger] = await tx.insert(ledgers).values({ name: input.name, ownerId: user.id, groupId }).returning({ id: ledgers.id });
    const ledgerId = ledger!.id;
    await tx.insert(members).values(people.map((person, position) => ({ ...person, ledgerId, position })));
    if (groupId) await linkNamesInGroup(tx, groupId);
    await note(tx, user, ledgerId, "creó el quitt");
    return ledgerId;
  });
}

export async function renameLedger(db: Db, user: User, ledgerId: string, name: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    onlyOwner(ledger, user);
    if (name === ledger.name) return;
    await tx.update(ledgers).set({ name }).where(eq(ledgers.id, ledgerId));
    await note(tx, user, ledgerId, `le cambió el nombre al quitt: antes era «${ledger.name}»`);
  });
}

export async function deleteLedger(db: Db, user: User, ledgerId: string): Promise<void> {
  await changePeople(db, user, ledgerId, async (tx, ledger) => {
    onlyOwner(ledger, user);
    await requireNoGroupHistory(tx, ledger);
    if (ledger.groupId) await keepInGroup(tx, ledger.groupId, ledger.members.map((m) => m.id));
    await tx.delete(adjustments).where(eq(adjustments.ledgerId, ledgerId));
    // Expenses and payments point at members, so they go first.
    await tx.delete(payments).where(eq(payments.ledgerId, ledgerId));
    await tx.delete(expenses).where(eq(expenses.ledgerId, ledgerId));
    await tx.delete(recurring).where(eq(recurring.ledgerId, ledgerId));
    await tx.delete(ledgers).where(eq(ledgers.id, ledgerId));
  });
}

export async function addMember(db: Db, user: User, ledgerId: string, name: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    if (ledger.members.some((m) => sameName(m.name, name))) throw new UserError(`${name} ya está en la lista.`);
    const [last] = await tx.select({ position: max(members.position) }).from(members).where(eq(members.ledgerId, ledgerId));
    await tx.insert(members).values({ ledgerId, name, position: (last?.position ?? -1) + 1 });
    await note(tx, user, ledgerId, `agregó a ${name}`);
    if (ledger.groupId) await linkNamesInGroup(tx, ledger.groupId);
  });
}

export async function renameMember(db: Db, user: User, ledgerId: string, memberId: string, name: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    requireMembers(ledger, [memberId]);
    if (ledger.members.some((m) => m.id !== memberId && sameName(m.name, name))) throw new UserError(`${name} ya está en la lista.`);
    const old = nameOf(ledger, memberId);
    if (name === old) return;
    await tx.update(members).set({ name }).where(eq(members.id, memberId));
    await note(tx, user, ledgerId, `cambió el nombre de ${old} por ${name}`);
  });
}

export async function removeMember(db: Db, user: User, ledgerId: string, memberId: string): Promise<void> {
  await changePeople(db, user, ledgerId, async (tx, ledger) => {
    requireMembers(ledger, [memberId]);
    if (ledger.members.find((m) => m.id === memberId)?.userId === ledger.ownerId) {
      throw new UserError("No se puede quitar a quien creó el quitt.");
    }
    const used = ledger.expenses.some((e) => e.payerId === memberId || e.shares.some((s) => s.memberId === memberId))
      || ledger.payments.some((p) => p.from === memberId || p.to === memberId)
      || ledger.recurring.some((r) => r.payerId === memberId || r.shares.some((s) => s.memberId === memberId))
      || (await tx.select({ id: adjustments.id }).from(adjustments).where(eq(adjustments.memberId, memberId)).limit(1)).length > 0
      || (await tx.select({ id: groupPayments.id }).from(groupPayments)
        .where(or(eq(groupPayments.fromId, memberId), eq(groupPayments.toId, memberId))).limit(1)).length > 0;
    if (used) throw new UserError("Esta persona ya tiene gastos, pagos o cobros periódicos. Quítala de ellos primero.");
    if (ledger.groupId) await keepInGroup(tx, ledger.groupId, [memberId]);
    await tx.delete(members).where(eq(members.id, memberId));
    await note(tx, user, ledgerId, `quitó a ${nameOf(ledger, memberId)}`);
  });
}

export async function updateLedger(db: Db, user: User, ledgerId: string, input: { name: string; groupId: string | null }): Promise<void> {
  await db.transaction(async (tx) => {
    await moveLedger(tx, user, ledgerId, input.groupId);
    await renameLedger(tx, user, ledgerId, input.name);
  });
}

export function requireMembers(ledger: Ledger, ids: string[]): void {
  if (!ids.every((id) => ledger.members.some((m) => m.id === id))) throw new UserError("Esa persona no está en el quitt.");
}

export function sharesFor(ledger: Ledger, input: Split & { amount: number; payerId: string }): ExpenseShare[] {
  requireMembers(ledger, [input.payerId, ...input.participantIds]);
  return sharesOf(input.amount, ledger.members.map((m) => m.id), input);
}

async function saveReceipt(tx: Db, expenseId: string, receipt: ReceiptChange): Promise<void> {
  if (receipt === undefined) return;
  await tx.delete(receipts).where(eq(receipts.expenseId, expenseId));
  if (receipt) await tx.insert(receipts).values({ ...receipt, expenseId });
}

export async function addExpense(db: Db, user: User, ledgerId: string, input: ExpenseInput, receipt?: ReceiptChange): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const shares = sharesFor(ledger, input);
    const { title, amount, payerId, spentOn, mode: split } = input;
    const [row] = await tx.insert(expenses).values({ ledgerId, title, amount, payerId, spentOn, split }).returning({ id: expenses.id });
    await tx.insert(expenseShares).values(shares.map((share) => ({ ...share, expenseId: row!.id })));
    await saveReceipt(tx, row!.id, receipt);
    await note(tx, user, ledgerId, `agregó ${describeExpense(ledger, { ...input, split, shares })}`);
  });
}

export async function updateExpense(db: Db, user: User, ledgerId: string, expenseId: string, input: ExpenseInput, receipt?: ReceiptChange): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const old = ledger.expenses.find((e) => e.id === expenseId);
    if (!old) throw new UserError("Ese gasto ya no existe.");
    const shares = sharesFor(ledger, input);
    const { title, amount, payerId, spentOn, mode: split = "equal" } = input;
    const handedIn = [...old.transferReceipts.map((r) => r.memberId), ...ledger.payments.filter((p) => p.expenseId === expenseId).map((p) => p.from)];
    if (handedIn.some((id) => id === payerId || !shares.some((s) => s.memberId === id))) {
      throw new UserError("Alguien ya pagó su parte de este cobro. Desmárcalo y quita su comprobante antes de cambiar quién paga o quién participa.");
    }
    await tx.update(expenses).set({ title, amount, payerId, spentOn, split }).where(eq(expenses.id, expenseId));
    await tx.delete(expenseShares).where(eq(expenseShares.expenseId, expenseId));
    await tx.insert(expenseShares).values(shares.map((share) => ({ ...share, expenseId })));
    await saveReceipt(tx, expenseId, receipt);
    const changes = describeChanges(ledger, old, { ...input, split, shares });
    if (receipt) changes.push(old.receipt ? "reemplazó el soporte" : "agregó un soporte");
    if (receipt === null && old.receipt) changes.push("quitó el soporte");
    if (changes.length) await note(tx, user, ledgerId, `cambió el gasto «${old.title}»: ${changes.join("; ")}`);
  });
}

export async function deleteExpense(db: Db, user: User, ledgerId: string, expenseId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const old = ledger.expenses.find((e) => e.id === expenseId);
    if (!old) return;
    await tx.delete(expenses).where(eq(expenses.id, expenseId));
    await note(tx, user, ledgerId, `eliminó ${describeExpense(ledger, old)}`);
  });
}

const describeTransfer = (ledger: Ledger, { from, to, amount }: Transfer) =>
  `la transferencia de ${formatMoney(amount)} de ${nameOf(ledger, from)} a ${nameOf(ledger, to)}`;

/** Records a transfer only while the plan still asks for it, so a double tap or an old page pays nothing twice. */
export async function markPaid(db: Db, user: User, ledgerId: string, transfer: Transfer): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    if (ledger.groupId && (await openGroupPayments(tx, ledger.groupId)).length > 0) {
      throw new UserError("El grupo ya tiene pagos registrados. Termina de resolverlo desde el grupo.");
    }
    const { from, to, amount } = transfer;
    if (!ledger.plan.some((t) => t.from === from && t.to === to && t.amount === amount)) {
      throw new UserError("Los saldos cambiaron. Revisa de nuevo las transferencias.");
    }
    await tx.insert(payments).values({ ledgerId, fromId: from, toId: to, amount });
    await note(tx, user, ledgerId, `marcó como pagada ${describeTransfer(ledger, transfer)}`);
  });
}

export async function undoPayment(db: Db, user: User, ledgerId: string, paymentId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const old = ledger.payments.find((p) => p.id === paymentId);
    if (!old) return;
    await tx.delete(payments).where(eq(payments.id, paymentId));
    await note(tx, user, ledgerId, `deshizo ${describeTransfer(ledger, old)}`);
  });
}
