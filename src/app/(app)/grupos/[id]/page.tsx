import Link from "next/link";
import { Balance, balanceWord } from "@/components/balance";
import { EditGroup } from "@/components/edit-group";
import { Icon } from "@/components/icon";
import { LedgerList } from "@/components/ledger-list";
import { NewLedger } from "@/components/new-ledger";
import { myGroup, myGroups } from "@/server/queries";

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
  const hint = together === 0
    ? "No hay nada pendiente entre ustedes."
    : group.payments.length === 0 && apart > together
      ? `Juntas se resuelven con ${together} ${together === 1 ? "transferencia" : "transferencias"}, en vez de ${apart} por separado.`
      : together === 1 ? "Falta 1 transferencia." : `Faltan ${together} transferencias.`;

  return (
    <div className="stack">
      <Link className="back" href="/"><Icon name="back" />Inicio</Link>
      <div>
        <h1>{group.name}</h1>
        <p className="secondary">{new Intl.ListFormat("es").format(group.people.map((p) => p.name))}</p>
        {group.ownerId === user.id && <EditGroup id={group.id} name={group.name} />}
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
        <div className="bar"><h2>Cuentas</h2><NewLedger label="Agregar cuenta" groups={(await myGroups()).map(({ id, name }) => ({ id, name }))} groupId={group.id} /></div>
        {ledgers.length > 0 ? <LedgerList ledgers={ledgers} /> : (
          <p className="card padded secondary">Este grupo está vacío. Agrega una cuenta nueva, o abre una que ya tengas y elige este grupo en «Editar cuenta».</p>
        )}
      </section>
      {ledgers.length > 0 && (
        <section className="section">
          <h2>Saldo de cada persona</h2>
          <ul className="card list">
            {group.people.map((person) => (
              <li key={person.key} className="row">
                <span className={`avatar${person.userId ? " linked" : ""}`} aria-hidden="true">{[...person.name][0]?.toUpperCase()}</span>
                <span className="grow">{person.key === myKey ? "Tú" : person.name}</span>
                <Balance amount={group.balances[person.key] ?? 0} signed />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
