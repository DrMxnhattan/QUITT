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
  const groups = (await myGroups()).map(({ id, name }) => ({ id, name }));
  const group = groups.find((g) => g.id === ledger.groupId);
  return (
    <div className="stack">
      <Link className="back" href={group ? `/grupos/${group.id}` : "/"}><Icon name="back" />{group?.name ?? "Inicio"}</Link>
      <LedgerView key={ledger.id} ledger={ledger} myId={myId} isOwner={ledger.ownerId === user.id} groups={groups} today={today()} />
    </div>
  );
}
