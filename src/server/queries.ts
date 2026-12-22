import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import type { Transfer } from "@/lib/balances";
import { getDb } from "./db";
import { getGroup, listGroups } from "./groups";
import { getLedger, listLedgers } from "./ledgers";
import { methodsOf } from "./payment-methods";
import { requireUser } from "./session";

export const myLedgers = cache(async () => {
  const user = await requireUser();
  return (await listLedgers(await getDb(), user)).map((ledger) => {
    const me = ledger.members.find((m) => m.userId === user.id);
    return { ...ledger, myBalance: me ? (ledger.balances[me.id] ?? 0) : 0 };
  });
});

export const myGroups = cache(async () => {
  const user = await requireUser();
  return (await listGroups(await getDb(), user)).map((group) => {
    const me = group.people.find((p) => p.userId === user.id);
    return { ...group, myBalance: me ? (group.balances[me.key] ?? 0) : 0 };
  });
});

export const myGroup = cache(async (id: string) => {
  const user = await requireUser();
  const group = z.uuid().safeParse(id).success ? await getGroup(await getDb(), user, id) : null;
  if (!group) notFound();
  return { user, group, myKey: group.people.find((p) => p.userId === user.id)?.key ?? null };
});

export const myLedger = cache(async (id: string) => {
  const user = await requireUser();
  const ledger = z.uuid().safeParse(id).success ? await getLedger(await getDb(), user, id) : null;
  if (!ledger) notFound();
  return { user, ledger, myId: ledger.members.find((m) => m.userId === user.id)?.id ?? null };
});

/** Payment details, by id in the plan, of only the people whom the reader (`me`) has to pay. */
export async function payeeMethods(plan: Transfer[], me: string | null, userOf: (id: string) => string | null | undefined) {
  const payees = plan.filter((t) => me !== null && t.from === me).map((t) => ({ id: t.to, userId: userOf(t.to) }));
  const byUser = await methodsOf(await getDb(), payees.flatMap((p) => p.userId ?? []));
  return new Map(payees.map((p) => [p.id, (p.userId && byUser.get(p.userId)) || []]));
}
