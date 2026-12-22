import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { getDb } from "./db";
import { getLedger, listLedgers } from "./ledgers";
import { requireUser } from "./session";

export const myLedgers = cache(async () => {
  const user = await requireUser();
  return (await listLedgers(await getDb(), user)).map((ledger) => {
    const me = ledger.members.find((m) => m.userId === user.id);
    return { ...ledger, myBalance: me ? (ledger.balances[me.id] ?? 0) : 0 };
  });
});

export const myLedger = cache(async (id: string) => {
  const user = await requireUser();
  const ledger = z.uuid().safeParse(id).success ? await getLedger(await getDb(), user, id) : null;
  if (!ledger) notFound();
  return { user, ledger, myId: ledger.members.find((m) => m.userId === user.id)?.id ?? null };
});
