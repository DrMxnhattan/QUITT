import "server-only";
import { and, eq, lte } from "drizzle-orm";
import { FREQUENCIES, formatDate, formatDay, missingCharges, nextOccurrence, type Frequency } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { sharesOf, splitFrom, valueOf, type ExpenseShare, type Split } from "@/lib/split";
import { describeChanges, note } from "./activity";
import type { User } from "./auth";
import type { Db } from "./db";
import { change, sharesFor, type Ledger } from "./ledgers";
import { expenseShares, expenses, ledgers, members, payments, recurring, recurringMembers } from "./schema";
import { moveToCharge } from "./share-payments";

export type RecurringInput = { title: string; amount: number; payerId: string; frequency: Frequency; nextDue: string } & Split;

function find(ledger: Ledger, recurringId: string) {
  const found = ledger.recurring.find((r) => r.id === recurringId);
  if (!found) throw new UserError("Ese pago periódico ya no existe.");
  return found;
}

export async function addRecurring(db: Db, user: User, ledgerId: string, input: RecurringInput): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const shares = sharesFor(ledger, input);
    const { title, amount, payerId, frequency, nextDue, mode: split = "equal" } = input;
    const [row] = await tx.insert(recurring).values({ ledgerId, title, amount, payerId, frequency, nextDue, startsOn: nextDue, split }).returning({ id: recurring.id });
    await tx.insert(recurringMembers).values(shares.map((share) => ({ recurringId: row!.id, memberId: share.memberId, value: valueOf(split, share) })));
    await note(tx, user, ledgerId, `agregó el pago periódico «${input.title}» de ${formatMoney(input.amount)}, ${FREQUENCIES[input.frequency].toLowerCase()}`);
  });
}

/**
 * Changes the charges to come. Those already made stay as expenses.
 * `since` also makes the ones that are missing from that day to `today`, as the recurring expense is now.
 */
export async function updateRecurring(db: Db, user: User, ledgerId: string, recurringId: string, input: RecurringInput, past?: { since: string; today: string }): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const old = find(ledger, recurringId);
    const shares = sharesFor(ledger, input);
    const { title, amount, payerId, frequency, nextDue, mode: split = "equal" } = input;
    const advances = new Map(old.advances.map((a) => [a.memberId, a.amount]));
    const handedIn = [...advances.keys(), ...old.transferReceipts.map((r) => r.memberId)];
    if (handedIn.length > 0 && (input.payerId !== old.payerId || handedIn.some((id) => !shares.some((s) => s.memberId === id)))) {
      throw new UserError("Alguien ya pagó su parte del próximo cobro. Desmárcalo y quita su comprobante antes de cambiar quién paga o quién participa.");
    }
    const charged = ledger.expenses.filter((e) => e.recurringId === recurringId).map((e) => e.spentOn);
    if (nextDue !== old.nextDue && charged.includes(nextDue)) throw new UserError(`Ya hay un cobro del ${formatDate(nextDue)}. Elige otra fecha.`);
    const moved = input.nextDue !== old.nextDue || input.frequency !== old.frequency;
    await tx.update(recurring).set({ title, amount, payerId, frequency, nextDue, split, ...(moved && { startsOn: input.nextDue }) }).where(eq(recurring.id, recurringId));
    await tx.delete(recurringMembers).where(eq(recurringMembers.recurringId, recurringId));
    await tx.insert(recurringMembers)
      .values(shares.map((share) => ({ recurringId, memberId: share.memberId, value: valueOf(split, share), advance: advances.get(share.memberId) ?? null })));
    const changes = describeChanges(ledger, old, { ...input, split, shares });
    if (input.frequency !== old.frequency) changes.push(`se repite ${FREQUENCIES[input.frequency].toLowerCase()}`);
    if (input.nextDue !== old.nextDue) changes.push(`el próximo cobro es el ${formatDay(input.nextDue)}`);
    if (changes.length) await note(tx, user, ledgerId, `cambió el pago periódico «${old.title}»: ${changes.join("; ")}`);
    if (past) {
      const dates = missingCharges(past.since, frequency, past.today, [...charged, nextDue]);
      if (dates.length === 0) throw new UserError("No falta ningún cobro desde esa fecha.");
      await makeCharges(tx, { id: recurringId, ledgerId, title, amount, payerId, split, shares }, dates);
    }
  });
}

export async function deleteRecurring(db: Db, user: User, ledgerId: string, recurringId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const old = find(ledger, recurringId);
    if (old.advances.length > 0) {
      throw new UserError("Alguien ya pagó su parte del próximo cobro. Desmárcalo antes de eliminarlo.");
    }
    await tx.delete(recurring).where(eq(recurring.id, recurringId));
    await note(tx, user, ledgerId, `eliminó el pago periódico «${old.title}» de ${formatMoney(old.amount)}`);
  });
}

export async function setReminders(db: Db, user: User, ledgerId: string, recurringId: string, reminders: boolean): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    find(ledger, recurringId);
    await tx.update(recurring).set({ reminders }).where(eq(recurring.id, recurringId));
  });
}

type Charges = Pick<typeof recurring.$inferSelect, "id" | "ledgerId" | "title" | "amount" | "payerId" | "split"> & { shares: ExpenseShare[] };

/** Makes one expense for each date, and returns their ids in the same order. */
async function makeCharges(tx: Db, { id, shares, ...item }: Charges, dates: string[]): Promise<string[]> {
  if (dates.length === 0) return [];
  const made = await tx.insert(expenses).values(dates.map((spentOn) => ({ ...item, spentOn, recurringId: id }))).returning({ id: expenses.id, spentOn: expenses.spentOn });
  // In batches, because one statement takes a limited number of values.
  for (let i = 0; i < made.length; i += 100) {
    await tx.insert(expenseShares).values(made.slice(i, i + 100).flatMap((expense) => shares.map((share) => ({ ...share, expenseId: expense.id }))));
  }
  const what = `«${item.title}» por ${formatMoney(item.amount)}`;
  await note(tx, null, item.ledgerId, dates.length === 1
    ? `Se registró el cobro de ${what} del ${formatDate(dates[0]!)}`
    : `Se registraron ${dates.length} cobros de ${what} cada uno, del ${formatDate(dates[0]!)} al ${formatDate(dates.at(-1)!)}`);
  return dates.map((day) => made.find((expense) => expense.spentOn === day)!.id);
}

/**
 * Turns every charge due up to `today` into an expense, with the parts already paid as payments.
 * It runs before pages are read, so it also catches up after days with the application closed.
 */
export async function chargeDue(db: Db, today: string): Promise<void> {
  const due = await db.select({ id: recurring.id, ledgerId: recurring.ledgerId }).from(recurring).where(lte(recurring.nextDue, today));
  for (const { id, ledgerId } of due) {
    await db.transaction(async (tx) => {
      await tx.select({ id: ledgers.id }).from(ledgers).where(eq(ledgers.id, ledgerId)).for("update");
      // Read again under the lock: another request may have made this charge, or somebody may have changed it.
      const [item] = await tx.select().from(recurring).where(and(eq(recurring.id, id), lte(recurring.nextDue, today)));
      if (!item) return;
      const people = await tx.select({ memberId: recurringMembers.memberId, value: recurringMembers.value, advance: recurringMembers.advance }).from(recurringMembers)
        .innerJoin(members, eq(members.id, recurringMembers.memberId)).where(eq(recurringMembers.recurringId, id)).orderBy(members.position);
      const { title, amount, payerId, startsOn, frequency, split } = item;
      const shares = sharesOf(amount, people.map((p) => p.memberId), splitFrom(split, people));
      const dates: string[] = [];
      let on = item.nextDue;
      for (; on <= today; on = nextOccurrence(startsOn, frequency, on)) dates.push(on);
      // What people handed in was for the first of these charges.
      const [expenseId] = await makeCharges(tx, { id, ledgerId, title, amount, payerId, split, shares }, dates);
      await moveToCharge(tx, id, expenseId!);
      const advances = people.flatMap((p) => (p.advance === null ? [] : [{ ledgerId, fromId: p.memberId, toId: payerId, amount: p.advance, expenseId }]));
      if (advances.length) await tx.insert(payments).values(advances);
      await tx.update(recurringMembers).set({ advance: null }).where(eq(recurringMembers.recurringId, id));
      await tx.update(recurring).set({ nextDue: on }).where(eq(recurring.id, id));
    });
  }
}
