import Link from "next/link";
import { Icon } from "@/components/icon";
import { LedgerView } from "@/components/ledger-view";
import { today } from "@/lib/dates";
import { myLedger } from "@/server/queries";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: (await myLedger((await params).id)).ledger.name };
}

export default async function LedgerPage({ params }: Props) {
  const { ledger, user, myId } = await myLedger((await params).id);
  return (
    <div className="stack">
      <Link className="back" href="/"><Icon name="back" />Inicio</Link>
      <LedgerView key={ledger.id} ledger={ledger} myId={myId} isOwner={ledger.ownerId === user.id} today={today()} />
    </div>
  );
}
