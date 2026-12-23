import type { Transfer } from "./balances";

export type Person = { key: string; name: string; userId: string | null; memberIds: string[] };
type People = { members: { id: string; name: string; userId: string | null }[] };
type LedgerPeople = People & { balances: Record<string, number> };

/**
 * Finds who is who across the ledgers of a group. Members linked to the same user are one person.
 * A member without a user joins the only person with that name, or else the others without a user who share it.
 */
export function findPeople(ledgers: People[]): Person[] {
  const members = ledgers.flatMap((ledger) => ledger.members);
  const usersByName = new Map<string, Set<string>>();
  for (const { name, userId } of members) {
    if (!userId) continue;
    const key = name.toLowerCase();
    usersByName.set(key, (usersByName.get(key) ?? new Set()).add(userId));
  }
  const people = new Map<string, Person>();
  for (const { id, name, userId } of members) {
    const users = usersByName.get(name.toLowerCase());
    const user = userId ?? (users?.size === 1 ? [...users][0]! : null);
    const key = user ? `user:${user}` : `name:${name.toLowerCase()}`;
    const person = people.get(key) ?? { key, name, userId: user, memberIds: [] };
    person.memberIds.push(id);
    people.set(key, person);
  }
  return [...people.values()];
}

/** Adds up each person's balances in every ledger, plus the transfers already made for the whole group. */
export function groupBalances(people: Person[], ledgers: LedgerPeople[], payments: Transfer[]): Map<string, number> {
  const personOf = new Map(people.flatMap((person) => person.memberIds.map((id) => [id, person.key])));
  const totals = new Map(people.map((person) => [person.key, 0]));
  const add = (memberId: string, amount: number) => {
    const key = personOf.get(memberId);
    if (!key) throw new Error("Member outside the group: " + memberId);
    totals.set(key, totals.get(key)! + amount);
  };
  for (const ledger of ledgers) for (const [memberId, amount] of Object.entries(ledger.balances)) add(memberId, amount);
  for (const payment of payments) {
    add(payment.from, payment.amount);
    add(payment.to, -payment.amount);
  }
  return totals;
}
