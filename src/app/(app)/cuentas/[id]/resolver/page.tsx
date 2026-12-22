import Link from "next/link";
import { markPaid, undoPayment } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { Icon } from "@/components/icon";
import { AllSettled, Transfers, transfersLeft } from "@/components/transfers";
import { formatMoney } from "@/lib/money";
import { myGroup, myLedger, payeeMethods } from "@/server/queries";

export const metadata = { title: "Resolver" };

export default async function SettlePage({ params }: { params: Promise<{ id: string }> }) {
  const { ledger, myId } = await myLedger((await params).id);
  const { plan, payments, canEdit } = ledger;
  const members = new Map(ledger.members.map((m) => [m.id, m]));
  const nameOf = (id: string) => members.get(id)!.name;
  const group = ledger.groupId ? (await myGroup(ledger.groupId)).group : null;
  const groupStarted = Boolean(group?.payments.length);

  return (
    <div className="stack narrow">
      <Link className="back" href={`/cuentas/${ledger.id}`}><Icon name="back" />{ledger.name}</Link>
      <div>
        <h1>Resolver {ledger.name}</h1>
        {plan.length > 0 && <p className="secondary">{transfersLeft(plan.length)}</p>}
      </div>
      {group && plan.length > 0 && (
        <section className="card padded section">
          <p>{groupStarted
            ? `Ya hay pagos hechos con el grupo ${group.name}. Termina de resolverla desde allí.`
            : `Esta cuenta es del grupo ${group.name}. Resolver el grupo completo puede necesitar menos transferencias.`}</p>
          <Link className="button quiet" href={`/grupos/${group.id}/resolver`}>Ir al grupo</Link>
        </section>
      )}
      {plan.length === 0 && (
        <AllSettled title={ledger.expenses.length === 0 ? "Aún no hay gastos" : "Todos están en cero"}>
          <p className="secondary">{ledger.expenses.length === 0 ? "Cuando registres gastos, aquí verás quién le paga a quién." : "La cuenta está resuelta."}</p>
        </AllSettled>
      )}
      {!groupStarted && (
        <Transfers plan={plan} me={myId} nameOf={nameOf}
          methods={await payeeMethods(plan, myId, (id) => members.get(id)?.userId)}
          onPaid={canEdit ? (t) => markPaid.bind(null, ledger.id, t.from, t.to, t.amount) : undefined} />
      )}
      {payments.length > 0 && (
        <section className="section">
          <h2>Ya pagadas</h2>
          <ul className="card list">
            {payments.map((p) => (
              <li key={p.id} className="row">
                <span className="grow"><span>{nameOf(p.from)} le pagó a {nameOf(p.to)}</span><span className="secondary">{formatMoney(p.amount)}</span></span>
                {canEdit && <ActionButton className="link" action={undoPayment.bind(null, ledger.id, p.id)}>Deshacer</ActionButton>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
