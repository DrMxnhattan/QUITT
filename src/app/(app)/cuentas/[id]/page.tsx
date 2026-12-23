import Link from "next/link";
import { Icon } from "@/components/icon";
import { LedgerView } from "@/components/ledger-view";
import { today } from "@/lib/dates";
import { myGroups, myLedger } from "@/server/queries";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: (await myLedger((await params).id)).ledger.name };
}

export default async function LedgerPage({ params }: Props) {
  const { ledger, user, myId } = await myLedger((await params).id);
  const all = await myGroups();
  const groups = all.map(({ id, name }) => ({ id, name }));
  const inLedger = new Set(ledger.members.flatMap((m) => [m.id, m.userId]));
  const groupPeople = (all.find((g) => g.id === ledger.groupId)?.people ?? [])
    .filter((p) => !inLedger.has(p.userId ?? "") && !p.memberIds.some((id) => inLedger.has(id))).map((p) => p.name);
  const group = groups.find((g) => g.id === ledger.groupId);
  return (
    <div className="stack">
      <Link className="back" href={group ? `/grupos/${group.id}` : "/"}><Icon name="back" />{group?.name ?? "QUITT"}</Link>
      <LedgerView key={ledger.id} ledger={ledger} myId={myId} isOwner={ledger.ownerId === user.id} groups={groups} groupPeople={groupPeople} today={today()} />
    </div>
  );
}
