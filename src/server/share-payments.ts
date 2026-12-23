import "server-only";
import { and, eq } from "drizzle-orm";
import { formatDate } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { nameOf, note } from "./activity";
import type { User } from "./auth";
import type { Db } from "./db";
import { change, openGroupPayments, type Ledger, type ReceiptChange } from "./ledgers";
import { payments, recurringMembers, transferReceipts } from "./schema";

/** One person's part of a charge: of the next one of a recurring expense, due on `due`, or of one already made. */
export type SharePart = { memberId: string } & ({ recurringId: string; due: string } | { expenseId: string });
/** Whatever is left out stays as it is. */
export type SharePartChange = { paid?: boolean; receipt?: ReceiptChange };

const CHANGED = "Este cobro cambió. Recarga la página.";

function find(ledger: Ledger, part: SharePart) {
  const next = "recurringId" in part;
  const item = next
    ? ledger.recurring.find((r) => r.id === part.recurringId && r.nextDue === part.due)
    : ledger.expenses.find((e) => e.id === part.expenseId);
  const share = item?.shares.find((s) => s.memberId === part.memberId);
  if (!item || !share || part.memberId === item.payerId) throw new UserError(CHANGED);
  const when = next ? `el próximo cobro de «${item.title}»` : `«${item.title}» del ${formatDate((item as Ledger["expenses"][number]).spentOn)}`;
  return { item, amount: share.amount, what: `la parte de ${nameOf(ledger, part.memberId)} en ${when}` };
}

/**
 * Notes that somebody gave the payer their part, or takes that back, and keeps the file that shows it.
 * For the next charge the money waits as an advance. For one already made it is a payment, which changes the balances.
 */
export async function changeSharePart(db: Db, user: User, ledgerId: string, part: SharePart, { paid, receipt }: SharePartChange): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    const { item, amount, what } = find(ledger, part);
    const { memberId } = part;
    if (receipt !== undefined) {
      const owner = "recurringId" in part ? { recurringId: part.recurringId } : { expenseId: part.expenseId };
      const place = "recurringId" in part ? eq(transferReceipts.recurringId, part.recurringId) : eq(transferReceipts.expenseId, part.expenseId);
      const had = (await tx.delete(transferReceipts).where(and(place, eq(transferReceipts.memberId, memberId))).returning({ id: transferReceipts.id })).length > 0;
      if (receipt) await tx.insert(transferReceipts).values({ ...receipt, ...owner, memberId });
      if (receipt || had) await note(tx, user, ledgerId, `${receipt ? (had ? "reemplazó" : "subió") : "quitó"} el comprobante de ${what}`);
    }
    if (paid === undefined) return;

    if ("recurringId" in part) {
      if (paid === ledger.recurring.find((r) => r.id === part.recurringId)!.advances.some((a) => a.memberId === memberId)) return;
      await tx.update(recurringMembers).set({ advance: paid ? amount : null })
        .where(and(eq(recurringMembers.recurringId, part.recurringId), eq(recurringMembers.memberId, memberId)));
    } else {
      if (paid === ledger.payments.some((p) => p.expenseId === part.expenseId && p.from === memberId)) return;
      if (ledger.groupId && (await openGroupPayments(tx, ledger.groupId)).length > 0) {
        throw new UserError("El grupo ya tiene pagos registrados. Termina de resolverlo desde el grupo.");
      }
      if (paid) await tx.insert(payments).values({ ledgerId, fromId: memberId, toId: item.payerId, amount, expenseId: part.expenseId });
      else await tx.delete(payments).where(and(eq(payments.expenseId, part.expenseId), eq(payments.fromId, memberId)));
    }
    await note(tx, user, ledgerId, paid ? `marcó como pagada ${what}, de ${formatMoney(amount)}` : `desmarcó ${what}`);
  });
}

/** Once a charge is made, what was handed in for it goes along. */
export async function moveToCharge(tx: Db, recurringId: string, expenseId: string): Promise<void> {
  await tx.update(transferReceipts).set({ recurringId: null, expenseId }).where(eq(transferReceipts.recurringId, recurringId));
}
