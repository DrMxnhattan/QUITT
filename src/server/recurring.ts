import "server-only";
import { and, eq, isNull, lte } from "drizzle-orm";
import { FREQUENCIES, formatDay, nextOccurrence, type Frequency } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { sharesOf, splitFrom, valueOf, type Split } from "@/lib/split";
import { describeChanges, nameOf, note } from "./activity";
import type { User } from "./auth";
import type { Db } from "./db";
import { change, sharesFor, type Ledger } from "./ledgers";
import { expenseShares, expenses, ledgers, members, payments, recurring, recurringMembers } from "./schema";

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

/** Changes the charges to come. Those already made stay as expenses. */
export async function updateRecurring(db: Db, user: User, ledgerId: string, recurringId: string, input: RecurringInput): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const old = find(ledger, recurringId);
    const shares = sharesFor(ledger, input);
    const { title, amount, payerId, frequency, nextDue, mode: split = "equal" } = input;
    const advances = new Map(old.advances.map((a) => [a.memberId, a.amount]));
    if (advances.size > 0 && (input.payerId !== old.payerId || [...advances.keys()].some((id) => !shares.some((s) => s.memberId === id)))) {
      throw new UserError("Alguien ya pagó su parte del próximo cobro. Desmárcalo antes de cambiar quién paga o quién participa.");
    }
    const moved = input.nextDue !== old.nextDue || input.frequency !== old.frequency;
    await tx.update(recurring).set({ title, amount, payerId, frequency, nextDue, split, ...(moved && { startsOn: input.nextDue }) }).where(eq(recurring.id, recurringId));
    await tx.delete(recurringMembers).where(eq(recurringMembers.recurringId, recurringId));
    await tx.insert(recurringMembers)
      .values(shares.map((share) => ({ recurringId, memberId: share.memberId, value: valueOf(split, share), advance: advances.get(share.memberId) ?? null })));
    const changes = describeChanges(ledger, old, { ...input, split, shares });
    if (input.frequency !== old.frequency) changes.push(`se repite ${FREQUENCIES[input.frequency].toLowerCase()}`);
    if (input.nextDue !== old.nextDue) changes.push(`el próximo cobro es el ${formatDay(input.nextDue)}`);
    if (changes.length) await note(tx, user, ledgerId, `cambió el pago periódico «${old.title}»: ${changes.join("; ")}`);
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

/** Notes that somebody gave the payer their part of the charge due on `due`, or takes that back. */
export async function setAdvance(db: Db, user: User, ledgerId: string, recurringId: string, memberId: string, due: string, paid: boolean): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const item = find(ledger, recurringId);
    const share = item.shares.find((s) => s.memberId === memberId);
    if (!share || memberId === item.payerId || item.nextDue !== due) throw new UserError("Este cobro cambió. Recarga la página.");
    const row = and(eq(recurringMembers.recurringId, recurringId), eq(recurringMembers.memberId, memberId));
    await tx.update(recurringMembers).set({ advance: paid ? share.amount : null })
      .where(paid ? and(row, isNull(recurringMembers.advance)) : row);
    if (paid === item.advances.some((a) => a.memberId === memberId)) return;
    const what = `la parte de ${nameOf(ledger, memberId)} en el próximo cobro de «${item.title}»`;
    await note(tx, user, ledgerId, paid ? `marcó como pagada ${what}` : `desmarcó ${what}`);
  });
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
      let on = item.nextDue;
      while (on <= today) {
        const [expense] = await tx.insert(expenses).values({ ledgerId, title, amount, payerId, spentOn: on, split, recurringId: id }).returning({ id: expenses.id });
        await tx.insert(expenseShares).values(shares.map((share) => ({ ...share, expenseId: expense!.id })));
        await note(tx, null, ledgerId, `Se registró el cobro de «${title}» por ${formatMoney(amount)} del ${formatDay(on)}`);
        on = nextOccurrence(startsOn, frequency, on);
      }
      const advances = people.flatMap((p) => (p.advance === null ? [] : [{ ledgerId, fromId: p.memberId, toId: payerId, amount: p.advance }]));
      if (advances.length) await tx.insert(payments).values(advances);
      await tx.update(recurringMembers).set({ advance: null }).where(eq(recurringMembers.recurringId, id));
      await tx.update(recurring).set({ nextDue: on }).where(eq(recurring.id, id));
    });
  }
}
