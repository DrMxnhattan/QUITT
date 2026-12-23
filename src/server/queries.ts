import "server-only";
import { notFound } from "next/navigation";
import { today } from "@/lib/dates";
import { findNotices } from "@/lib/notices";
import { cache } from "react";
import { z } from "zod";
import type { Transfer } from "@/lib/balances";
import { getDb } from "./db";
import { getGroup, listGroups } from "./groups";
import { getLedger, listLedgers } from "./ledgers";
import { methodsOf } from "./payment-methods";
import { chargeDue } from "./recurring";
import { requireUser } from "./session";

export const myLedgers = cache(async () => {
  const user = await requireUser();
  return (await listLedgers(await upToDateDb(), user)).map((ledger) => {
    const me = ledger.members.find((m) => m.userId === user.id);
    return { ...ledger, myBalance: me ? (ledger.balances[me.id] ?? 0) : 0 };
  });
});

/** The database once every recurring charge due today has been made. */
const upToDateDb = cache(async () => {
  const db = await getDb();
  await chargeDue(db, today());
  return db;
});

export const myNotices = cache(async () => {
  const user = await requireUser();
  const groups = new Map((await myGroups()).map((group) => [group.id, group]));
  const ledgers = (await myLedgers()).map((ledger) => {
    const group = ledger.groupId ? groups.get(ledger.groupId) : undefined;
    const { name, myBalance } = group ?? ledger;
    return { ...ledger, settle: { name, myBalance, href: group ? `/grupos/${group.id}/resolver` : `/cuentas/${ledger.id}/resolver` } };
  });
  return findNotices(ledgers, user.id, today());
});

export const myGroups = cache(async () => {
  const user = await requireUser();
  return (await listGroups(await upToDateDb(), user)).map((group) => {
    const me = group.people.find((p) => p.userId === user.id);
    return { ...group, myBalance: me ? (group.balances[me.key] ?? 0) : 0 };
  });
});

/** The groups where a new ledger can go, with who would take part in it. */
export async function myGroupChoices() {
  const user = await requireUser();
  return (await myGroups()).map(({ id, name, people }) => ({ id, name, people: people.map((p) => ({ key: p.key, name: p.name, isMe: p.userId === user.id })) }));
}

export const myGroup = cache(async (id: string) => {
  const user = await requireUser();
  const group = z.uuid().safeParse(id).success ? await getGroup(await upToDateDb(), user, id) : null;
  if (!group) notFound();
  return { user, group, myKey: group.people.find((p) => p.userId === user.id)?.key ?? null };
});

export const myLedger = cache(async (id: string) => {
  const user = await requireUser();
  const ledger = z.uuid().safeParse(id).success ? await getLedger(await upToDateDb(), user, id) : null;
  if (!ledger) notFound();
  return { user, ledger, myId: ledger.members.find((m) => m.userId === user.id)?.id ?? null };
});

/** Payment details, by id in the plan, of only the people whom the reader (`me`) has to pay. */
export async function payeeMethods(plan: Transfer[], me: string | null, userOf: (id: string) => string | null | undefined) {
  const payees = plan.filter((t) => me !== null && t.from === me).map((t) => ({ id: t.to, userId: userOf(t.to) }));
  const byUser = await methodsOf(await getDb(), payees.flatMap((p) => p.userId ?? []));
  return new Map(payees.map((p) => [p.id, (p.userId && byUser.get(p.userId)) || []]));
}
