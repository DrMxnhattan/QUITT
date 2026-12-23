import "server-only";
import { asc, eq } from "drizzle-orm";
import { findPeople, type Person } from "@/lib/people";
import type { Db } from "./db";
import { groupMembers, ledgers, members } from "./schema";

/** `memberIds` are theirs in the group's ledgers. `rosterId` is their own place in the group, which they keep without any ledger. */
export type GroupPerson = Person & { rosterId: string | null };

/** Who is in a group: everybody in its ledgers, oldest first, and then whoever is only in the group itself. */
export async function peopleOf(db: Db, groupId: string): Promise<GroupPerson[]> {
  const inLedgers = await db.select({ id: members.id, name: members.name, userId: members.userId })
    .from(members).innerJoin(ledgers, eq(ledgers.id, members.ledgerId)).where(eq(ledgers.groupId, groupId))
    .orderBy(asc(ledgers.createdAt), asc(ledgers.id), asc(members.position));
  const roster = await db.select({ id: groupMembers.id, name: groupMembers.name, userId: groupMembers.userId })
    .from(groupMembers).where(eq(groupMembers.groupId, groupId)).orderBy(asc(groupMembers.createdAt), asc(groupMembers.name));
  const own = new Set(roster.map((r) => r.id));
  return findPeople([{ members: inLedgers }, { members: roster }]).map((person) => ({
    ...person, memberIds: person.memberIds.filter((id) => !own.has(id)), rosterId: person.memberIds.find((id) => own.has(id)) ?? null,
  }));
}

/** Gives these people their own place in the group, so that they stay in it when they leave a ledger. */
export async function keepInGroup(tx: Db, groupId: string, memberIds: string[]): Promise<void> {
  const leaving = (await peopleOf(tx, groupId)).filter((p) => !p.rosterId && p.memberIds.some((id) => memberIds.includes(id)));
  if (leaving.length === 0) return;
  await tx.insert(groupMembers).values(leaving.map(({ name, userId }) => ({ groupId, name, userId }))).onConflictDoNothing();
}
