import "server-only";
import { and, eq, gt, inArray, max, sql } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import { nameOf, note } from "./activity";
import type { User } from "./auth";
import type { Db } from "./db";
import { change, linkNamesInGroup, onlyOwner, sameName } from "./ledgers";
import { ledgers, members, users } from "./schema";

export type Invite = {
  ledgerId: string; ledgerName: string; ownerName: string;
  members: { id: string; name: string; taken: boolean; isMe: boolean }[];
};

/** Links stop working after a week, so that one that ends up in other hands is of little use. */
const working = (code: string) => and(eq(ledgers.inviteCode, code), gt(ledgers.inviteExpiresAt, new Date()));
const newLink = { inviteCode: sql`replace(gen_random_uuid()::text, '-', '')`, inviteExpiresAt: sql`now() + interval '7 days'` };

const INVALID = "Este enlace ya no sirve. Pide uno nuevo.";

/** What a link shows. Only pass the member names on to a signed-in user. */
export async function findInvite(db: Db, code: string, userId: string | null): Promise<Invite | null> {
  const [ledger] = await db.select({ id: ledgers.id, name: ledgers.name, ownerName: users.name })
    .from(ledgers).innerJoin(users, eq(users.id, ledgers.ownerId)).where(working(code));
  if (!ledger) return null;
  const people = await db.select().from(members).where(eq(members.ledgerId, ledger.id)).orderBy(members.position);
  return {
    ledgerId: ledger.id, ledgerName: ledger.name, ownerName: ledger.ownerName,
    members: people.map((m) => ({ id: m.id, name: m.name, taken: m.userId !== null, isMe: userId !== null && m.userId === userId })),
  };
}

/** Links the user to a name on the list, or adds them with a new one. Returns the ledger's id. */
export async function acceptInvite(db: Db, user: User, code: string, choice: { memberId: string } | { name: string }): Promise<string> {
  return db.transaction(async (tx) => {
    const [ledger] = await tx.select().from(ledgers).where(working(code)).for("update");
    if (!ledger) throw new UserError(INVALID);
    const people = await tx.select().from(members).where(eq(members.ledgerId, ledger.id));
    if (people.some((m) => m.userId === user.id)) return ledger.id;
    if ("memberId" in choice) {
      const member = people.find((m) => m.id === choice.memberId);
      if (!member || member.userId) throw new UserError("Ese nombre ya está asociado a otra persona.");
      await tx.update(members).set({ userId: user.id }).where(eq(members.id, member.id));
    } else {
      if (people.some((m) => sameName(m.name, choice.name))) throw new UserError("Ese nombre ya está en la lista. Elígelo ahí o usa otro.");
      const [last] = await tx.select({ position: max(members.position) }).from(members).where(eq(members.ledgerId, ledger.id));
      await tx.insert(members).values({ ledgerId: ledger.id, name: choice.name, userId: user.id, position: (last?.position ?? -1) + 1 });
    }
    const name = "memberId" in choice ? people.find((m) => m.id === choice.memberId)!.name : choice.name;
    await note(tx, user, ledger.id, `entró con el enlace de invitación como ${name}`);
    if (ledger.groupId) await linkNamesInGroup(tx, ledger.groupId);
    return ledger.id;
  });
}

/** The old link stops working. People who already joined stay. */
export async function renewInvite(db: Db, user: User, ledgerId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    onlyOwner(ledger, user);
    await tx.update(ledgers).set(newLink).where(eq(ledgers.id, ledgerId));
    await note(tx, user, ledgerId, "cambió el enlace de invitación");
  });
}

/** Whoever takes part can make a new link once the old one expired. */
export async function replaceExpiredInvite(db: Db, user: User, ledgerId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    if (ledger.inviteCode) return;
    await tx.update(ledgers).set(newLink).where(eq(ledgers.id, ledgerId));
    await note(tx, user, ledgerId, "creó un enlace de invitación");
  });
}

/** Undoes a mistaken link, in every ledger of the group: there, the same name is the same person. */
export async function unlinkMember(db: Db, user: User, ledgerId: string, memberId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    onlyOwner(ledger, user);
    const userId = ledger.members.find((m) => m.id === memberId)?.userId;
    if (!userId) return;
    const linked = ledger.groupId ? await tx.select().from(ledgers).where(eq(ledgers.groupId, ledger.groupId)) : [ledger];
    if (linked.some((l) => l.ownerId === userId)) throw new UserError("Esa persona creó una cuenta, así que no se puede desasociar.");
    await tx.update(members).set({ userId: null })
      .where(and(eq(members.userId, userId), inArray(members.ledgerId, linked.map((l) => l.id))));
    await note(tx, user, ledgerId, `desasoció el usuario de ${nameOf(ledger, memberId)}`);
  });
}
