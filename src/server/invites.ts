import "server-only";
import { and, eq, gt, inArray, max, sql } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import { nameOf, note, noteAll } from "./activity";
import type { User } from "./auth";
import type { Db } from "./db";
import { peopleOf } from "./group-people";
import * as groupChanges from "./groups";
import { change, linkNamesInGroup, onlyOwner, sameName } from "./ledgers";
import { groupMembers, groups, ledgers, members, users } from "./schema";

export type Invite = {
  /** The page that the link leads to. */
  path: string;
  name: string; ownerName: string;
  /** `id` is a member of the ledger, or the key of a person of the group. */
  members: { id: string; name: string; taken: boolean; isMe: boolean }[];
};

/** Links stop working after a week, so that one that ends up in other hands is of little use. */
const working = (table: typeof ledgers | typeof groups, code: string) => and(eq(table.inviteCode, code), gt(table.inviteExpiresAt, new Date()));
const newLink = { inviteCode: sql`replace(gen_random_uuid()::text, '-', '')`, inviteExpiresAt: sql`now() + interval '7 days'` };

const INVALID = "Este enlace ya no sirve. Pide uno nuevo.";
const TAKEN = "Ese nombre ya está asociado a otra persona.";
const REPEATED = "Ese nombre ya está en la lista. Elígelo ahí o usa otro.";

/** What a link shows. Only pass the member names on to a signed-in user. */
export async function findInvite(db: Db, code: string, userId: string | null): Promise<Invite | null> {
  const [ledger] = await db.select({ id: ledgers.id, name: ledgers.name, ownerName: users.name })
    .from(ledgers).innerJoin(users, eq(users.id, ledgers.ownerId)).where(working(ledgers, code));
  if (!ledger) return findGroupInvite(db, code, userId);
  const people = await db.select().from(members).where(eq(members.ledgerId, ledger.id)).orderBy(members.position);
  return {
    path: `/cuentas/${ledger.id}`, name: ledger.name, ownerName: ledger.ownerName,
    members: people.map((m) => ({ id: m.id, name: m.name, taken: m.userId !== null, isMe: userId !== null && m.userId === userId })),
  };
}

async function findGroupInvite(db: Db, code: string, userId: string | null): Promise<Invite | null> {
  const [group] = await db.select({ id: groups.id, name: groups.name, ownerName: users.name })
    .from(groups).innerJoin(users, eq(users.id, groups.ownerId)).where(working(groups, code));
  if (!group) return null;
  return {
    path: `/grupos/${group.id}`, name: group.name, ownerName: group.ownerName,
    members: (await peopleOf(db, group.id)).map((p) => ({ id: p.key, name: p.name, taken: p.userId !== null, isMe: userId !== null && p.userId === userId })),
  };
}

export type Choice = { memberId: string } | { name: string };

/** Links the user to a name on the list, or adds them with a new one. Returns the page to go to. */
export async function acceptInvite(db: Db, user: User, code: string, choice: Choice): Promise<string> {
  return db.transaction(async (tx) => {
    const [ledger] = await tx.select().from(ledgers).where(working(ledgers, code)).for("update");
    if (!ledger) return acceptGroupInvite(tx, user, code, choice);
    const path = `/cuentas/${ledger.id}`;
    const people = await tx.select().from(members).where(eq(members.ledgerId, ledger.id));
    if (people.some((m) => m.userId === user.id)) return path;
    if ("memberId" in choice) {
      const member = people.find((m) => m.id === choice.memberId);
      if (!member || member.userId) throw new UserError(TAKEN);
      await tx.update(members).set({ userId: user.id }).where(eq(members.id, member.id));
    } else {
      if (people.some((m) => sameName(m.name, choice.name))) throw new UserError(REPEATED);
      const [last] = await tx.select({ position: max(members.position) }).from(members).where(eq(members.ledgerId, ledger.id));
      await tx.insert(members).values({ ledgerId: ledger.id, name: choice.name, userId: user.id, position: (last?.position ?? -1) + 1 });
    }
    const name = "memberId" in choice ? people.find((m) => m.id === choice.memberId)!.name : choice.name;
    await note(tx, user, ledger.id, `entró con el enlace de invitación como ${name}`);
    if (ledger.groupId) await linkNamesInGroup(tx, ledger.groupId);
    return path;
  });
}

/** Whoever joins a group sees all of it, and takes part in the ledgers where their name already was. */
async function acceptGroupInvite(tx: Db, user: User, code: string, choice: Choice): Promise<string> {
  const [group] = await tx.select().from(groups).where(working(groups, code)).for("update");
  if (!group) throw new UserError(INVALID);
  const path = `/grupos/${group.id}`;
  const people = await peopleOf(tx, group.id);
  if (people.some((p) => p.userId === user.id)) return path;
  const person = "memberId" in choice ? people.find((p) => p.key === choice.memberId) : null;
  if ("memberId" in choice && (!person || person.userId)) throw new UserError(TAKEN);
  if ("name" in choice && people.some((p) => sameName(p.name, choice.name))) throw new UserError(REPEATED);
  const name = person?.name ?? ("name" in choice ? choice.name : "");
  if (person?.memberIds.length) await tx.update(members).set({ userId: user.id }).where(inArray(members.id, person.memberIds));
  if (person?.rosterId) await tx.update(groupMembers).set({ userId: user.id }).where(eq(groupMembers.id, person.rosterId));
  else await tx.insert(groupMembers).values({ groupId: group.id, userId: user.id, name });
  const inGroup = await tx.select({ id: ledgers.id }).from(ledgers).where(eq(ledgers.groupId, group.id));
  await noteAll(tx, user, inGroup.map((l) => l.id), `entró al grupo «${group.name}» con el enlace de invitación como ${name}`);
  return path;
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

export async function renewGroupInvite(db: Db, user: User, groupId: string): Promise<void> {
  await groupChanges.change(db, user, groupId, async (tx, group) => {
    onlyOwner(group, user, "el grupo");
    await tx.update(groups).set(newLink).where(eq(groups.id, groupId));
    await groupChanges.noteInGroup(tx, user, group, `cambió el enlace de invitación del grupo «${group.name}»`);
  });
}

export async function replaceExpiredGroupInvite(db: Db, user: User, groupId: string): Promise<void> {
  await groupChanges.change(db, user, groupId, async (tx, group) => {
    if (group.inviteCode) return;
    await tx.update(groups).set(newLink).where(eq(groups.id, groupId));
    await groupChanges.noteInGroup(tx, user, group, `creó un enlace de invitación para el grupo «${group.name}»`);
  });
}

/** Undoes a mistaken link, in the group and every ledger of it: there, the same name is the same person. */
export async function unlinkMember(db: Db, user: User, ledgerId: string, memberId: string): Promise<void> {
  await change(db, user, ledgerId, async (tx, ledger) => {
    onlyOwner(ledger, user);
    const userId = ledger.members.find((m) => m.id === memberId)?.userId;
    if (!userId) return;
    const linked = ledger.groupId ? await tx.select().from(ledgers).where(eq(ledgers.groupId, ledger.groupId)) : [ledger];
    if (linked.some((l) => l.ownerId === userId)) throw new UserError("Esa persona creó un quitt, así que no se puede desasociar.");
    if (ledger.groupId) {
      const [group] = await tx.select({ ownerId: groups.ownerId }).from(groups).where(eq(groups.id, ledger.groupId));
      if (group?.ownerId === userId) throw new UserError("Esa persona creó el grupo, así que no se puede desasociar.");
      await tx.update(groupMembers).set({ userId: null }).where(and(eq(groupMembers.userId, userId), eq(groupMembers.groupId, ledger.groupId)));
    }
    await tx.update(members).set({ userId: null })
      .where(and(eq(members.userId, userId), inArray(members.ledgerId, linked.map((l) => l.id))));
    await note(tx, user, ledgerId, `desasoció el usuario de ${nameOf(ledger, memberId)}`);
  });
}
