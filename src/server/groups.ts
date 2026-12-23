import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { planTransfers, type Transfer } from "@/lib/balances";
import { UserError } from "@/lib/errors";
import { groupBalances } from "@/lib/people";
import { formatMoney } from "@/lib/money";
import { noteAll } from "./activity";
import type { User } from "./auth";
import type { Db } from "./db";
import { peopleOf, type GroupPerson } from "./group-people";
import { groupVisibleTo, linkNamesInGroup, listLedgers, lockGroup, onlyOwner, openGroupPayments, sameName, type Ledger, type Payment } from "./ledgers";
import { adjustments, groupMembers, groupPayments, groupSettlements, groups, ledgers } from "./schema";

export type Settlement = { id: string; createdAt: Date; payments: Payment[] };
export type Group = {
  id: string; name: string; ownerId: string;
  /** While the link works. */
  inviteCode: string | null;
  inviteExpiresAt: Date;
  ledgers: Ledger[]; people: GroupPerson[];
  /** By person key. */
  balances: Record<string, number>;
  /** Transfers still needed, between person keys. */
  plan: Transfer[];
  /** Transfers made since the group was last settled, between member ids. */
  payments: Payment[];
  settlements: Settlement[];
};

const toPayment = (row: typeof groupPayments.$inferSelect): Payment => ({ id: row.id, from: row.fromId, to: row.toId, amount: row.amount });

async function load(db: Db, user: User, rows: (typeof groups.$inferSelect)[]): Promise<Group[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const visible = await listLedgers(db, user);
  const paid = await db.select().from(groupPayments).where(inArray(groupPayments.groupId, ids)).orderBy(desc(groupPayments.createdAt));
  const settled = await db.select().from(groupSettlements).where(inArray(groupSettlements.groupId, ids)).orderBy(desc(groupSettlements.createdAt));
  const peopleByGroup = new Map<string, GroupPerson[]>();
  for (const id of ids) peopleByGroup.set(id, await peopleOf(db, id));
  return rows.map(({ id, name, ownerId, inviteCode, inviteExpiresAt }) => {
    const own = visible.filter((ledger) => ledger.groupId === id).reverse();
    const payments = paid.filter((p) => p.groupId === id && !p.settlementId).map(toPayment);
    const people = peopleByGroup.get(id)!;
    const balances = groupBalances(people, own, payments);
    return {
      id, name, ownerId, inviteCode: inviteExpiresAt > new Date() ? inviteCode : null, inviteExpiresAt, ledgers: own, people, payments,
      balances: Object.fromEntries(balances), plan: planTransfers(balances),
      settlements: settled.filter((s) => s.groupId === id)
        .map((s) => ({ id: s.id, createdAt: s.createdAt, payments: paid.filter((p) => p.settlementId === s.id).map(toPayment) })),
    };
  });
}

export async function listGroups(db: Db, user: User): Promise<Group[]> {
  return load(db, user, await db.select().from(groups).where(groupVisibleTo(db, user.id)).orderBy(desc(groups.createdAt)));
}

export async function getGroup(db: Db, user: User, groupId: string): Promise<Group | null> {
  const rows = await db.select().from(groups).where(and(eq(groups.id, groupId), groupVisibleTo(db, user.id)));
  return (await load(db, user, rows))[0] ?? null;
}

/** Runs one change at a time per group, with its ledgers held still too. */
export function change<T>(db: Db, user: User, groupId: string, run: (tx: Db, group: Group) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await lockGroup(tx, user, groupId);
    await tx.select({ id: ledgers.id }).from(ledgers).where(eq(ledgers.groupId, groupId)).orderBy(ledgers.id).for("update");
    return run(tx, (await getGroup(tx, user, groupId))!);
  });
}

export async function createGroup(db: Db, user: User, name: string): Promise<string> {
  return db.transaction(async (tx) => {
    const [group] = await tx.insert(groups).values({ name, ownerId: user.id }).returning({ id: groups.id });
    await tx.insert(groupMembers).values({ groupId: group!.id, userId: user.id, name: user.name });
    return group!.id;
  });
}

export async function renameGroup(db: Db, user: User, groupId: string, name: string): Promise<void> {
  await change(db, user, groupId, async (tx, group) => {
    onlyOwner(group, user, "el grupo");
    await tx.update(groups).set({ name }).where(eq(groups.id, groupId));
  });
}

/** In every ledger of the group, since its transfers are for all of them. */
export const noteInGroup = (tx: Db, user: User, group: Group, summary: string) => noteAll(tx, user, group.ledgers.map((l) => l.id), summary);

export async function addGroupPerson(db: Db, user: User, groupId: string, name: string): Promise<void> {
  await change(db, user, groupId, async (tx, group) => {
    if (group.people.some((p) => sameName(p.name, name))) throw new UserError(`${name} ya está en el grupo.`);
    await tx.insert(groupMembers).values({ groupId, name });
    await linkNamesInGroup(tx, groupId);
    await noteInGroup(tx, user, group, `agregó a ${name} al grupo «${group.name}»`);
  });
}

/** Takes out somebody who is in none of the group's ledgers. */
export async function removeGroupPerson(db: Db, user: User, groupId: string, key: string): Promise<void> {
  await change(db, user, groupId, async (tx, group) => {
    const person = group.people.find((p) => p.key === key);
    if (!person) return;
    if (person.memberIds.length > 0) throw new UserError(`${person.name} está en algún quitt del grupo. Quítala de ahí primero.`);
    if (person.userId === group.ownerId) throw new UserError("No se puede quitar a quien creó el grupo.");
    if (person.userId) onlyOwner(group, user, "el grupo");
    await tx.delete(groupMembers).where(eq(groupMembers.id, person.rosterId!));
    await noteInGroup(tx, user, group, `quitó a ${person.name} del grupo «${group.name}»`);
  });
}

function describeTransfer(group: Group, { from, to, amount }: Transfer): string {
  const name = (id: string) => group.people.find((p) => p.key === id || p.memberIds.includes(id))?.name ?? "alguien";
  return `la transferencia de ${formatMoney(amount)} de ${name(from)} a ${name(to)} en el grupo «${group.name}»`;
}

/** The ledgers stay, outside any group, with the balances they have. */
export async function deleteGroup(db: Db, user: User, groupId: string): Promise<void> {
  await change(db, user, groupId, async (tx, group) => {
    onlyOwner(group, user, "el grupo");
    if (group.payments.length > 0) throw new UserError("Este grupo tiene pagos a medias. Termina de resolverlo o deshazlos primero.");
    await noteInGroup(tx, user, group, `eliminó el grupo «${group.name}»`);
    await tx.delete(groups).where(eq(groups.id, groupId));
  });
}

/** Brings every ledger to zero once the group as a whole is at zero. */
async function settle(tx: Db, group: Group): Promise<void> {
  const [settlement] = await tx.insert(groupSettlements).values({ groupId: group.id }).returning({ id: groupSettlements.id });
  const settlementId = settlement!.id;
  const rows = group.ledgers.flatMap((ledger) => Object.entries(ledger.balances)
    .filter(([, amount]) => amount !== 0)
    .map(([memberId, amount]) => ({ settlementId, ledgerId: ledger.id, memberId, amount: -amount })));
  if (rows.length) await tx.insert(adjustments).values(rows);
  if (group.payments.length) {
    await tx.update(groupPayments).set({ settlementId }).where(inArray(groupPayments.id, group.payments.map((p) => p.id)));
  }
}

export async function markGroupPaid(db: Db, user: User, groupId: string, transfer: Transfer): Promise<void> {
  await change(db, user, groupId, async (tx, group) => {
    const { from, to, amount } = transfer;
    const payer = group.people.find((p) => p.key === from);
    const payee = group.people.find((p) => p.key === to);
    if (!payer || !payee || !group.plan.some((t) => t.from === from && t.to === to && t.amount === amount)) {
      throw new UserError("Los saldos cambiaron. Revisa de nuevo las transferencias.");
    }
    await tx.insert(groupPayments).values({ groupId, fromId: payer.memberIds[0]!, toId: payee.memberIds[0]!, amount });
    await noteInGroup(tx, user, group, `marcó como pagada ${describeTransfer(group, transfer)}`);
    if (group.plan.length === 1) await settle(tx, (await getGroup(tx, user, groupId))!);
  });
}

/** For a group whose ledgers cancel each other out, so nobody has to pay. */
export async function closeGroup(db: Db, user: User, groupId: string): Promise<void> {
  await change(db, user, groupId, async (tx, group) => {
    if (group.plan.length > 0) throw new UserError("Todavía faltan transferencias en este grupo.");
    if (!group.ledgers.some((ledger) => ledger.plan.length > 0)) return;
    await settle(tx, group);
    await noteInGroup(tx, user, group, `dejó en cero los quitts del grupo «${group.name}»`);
  });
}

export async function undoGroupPayment(db: Db, user: User, groupId: string, paymentId: string): Promise<void> {
  await change(db, user, groupId, async (tx, group) => {
    const old = group.payments.find((p) => p.id === paymentId);
    if (!old) throw new UserError("Ese pago ya cambió. Recarga la página.");
    await tx.delete(groupPayments).where(eq(groupPayments.id, paymentId));
    await noteInGroup(tx, user, group, `deshizo ${describeTransfer(group, old)}`);
  });
}

/** Opens the group again. Its transfers stay as made, and each one can then be undone. */
export async function reopenGroup(db: Db, user: User, groupId: string, settlementId: string): Promise<void> {
  await change(db, user, groupId, async (tx, group) => {
    if (!group.settlements.some((s) => s.id === settlementId)) return;
    await tx.delete(adjustments).where(eq(adjustments.settlementId, settlementId));
    await tx.delete(groupSettlements).where(eq(groupSettlements.id, settlementId));
    await noteInGroup(tx, user, group, `volvió a abrir el grupo «${group.name}»`);
  });
}
