import Link from "next/link";
import { Balance, balanceWord } from "@/components/balance";
import { EditGroup } from "@/components/edit-group";
import { GroupPeople } from "@/components/group-people";
import { Icon } from "@/components/icon";
import { LedgerList } from "@/components/ledger-list";
import { NewLedger } from "@/components/new-ledger";
import { formatInstant } from "@/lib/dates";
import { myGroup, myGroupChoices } from "@/server/queries";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: (await myGroup((await params).id)).group.name };
}

export default async function GroupPage({ params }: Props) {
  const { group, user, myKey } = await myGroup((await params).id);
  const mine = myKey ? (group.balances[myKey] ?? 0) : 0;
  const apart = group.ledgers.reduce((sum, ledger) => sum + ledger.plan.length, 0);
  const together = group.plan.length;
  const ledgers = group.ledgers.map((ledger) => {
    const me = ledger.members.find((m) => m.userId === user.id);
    return { ...ledger, myBalance: me ? (ledger.balances[me.id] ?? 0) : 0 };
  });
  const isOwner = group.ownerId === user.id;
  const people = group.people.map((p) => ({
    key: p.key, name: p.name, isMe: p.key === myKey, hasUser: p.userId !== null, balance: group.balances[p.key] ?? 0,
    canRemove: p.memberIds.length === 0 && p.userId !== group.ownerId && (isOwner || !p.userId),
  }));
  const hint = together === 0
    ? "No hay nada pendiente entre ustedes."
    : group.payments.length === 0 && apart > together
      ? `Juntas se resuelven con ${together} ${together === 1 ? "transferencia" : "transferencias"}, en vez de ${apart} por separado.`
      : together === 1 ? "Falta 1 transferencia." : `Faltan ${together} transferencias.`;

  return (
    <div className="stack">
      <Link className="back" href="/"><Icon name="back" />QUITT</Link>
      <div>
        <h1>{group.name}</h1>
        <p className="secondary">{new Intl.ListFormat("es").format(group.people.map((p) => p.name))}</p>
        {isOwner && <EditGroup id={group.id} name={group.name} />}
      </div>
      {ledgers.length > 0 && (
        <section className="card padded bar">
          <div>
            <p className="secondary">{balanceWord(mine)} en todo el grupo</p>
            <p><Balance amount={mine} large /></p>
            <p className="secondary">{hint}</p>
          </div>
          <Link className="button" href={`/grupos/${group.id}/resolver`}>Resolver grupo</Link>
        </section>
      )}
      <section className="section">
        <div className="bar"><h2>Quitts</h2><NewLedger label="Agregar quitt" groups={await myGroupChoices()} groupId={group.id} /></div>
        {ledgers.length > 0 ? <LedgerList ledgers={ledgers} /> : (
          <p className="card padded secondary">Este grupo todavía no tiene quitts. Agrega un quitt nuevo, o abre uno que ya tengas y elige este grupo en «Editar quitt».</p>
        )}
      </section>
      <GroupPeople groupId={group.id} groupName={group.name} people={people} code={group.inviteCode} expires={formatInstant(group.inviteExpiresAt)} />
    </div>
  );
}
