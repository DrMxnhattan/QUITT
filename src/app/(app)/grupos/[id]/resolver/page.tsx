import Link from "next/link";
import { closeGroup, markGroupPaid, reopenGroup, undoGroupPayment } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { Icon } from "@/components/icon";
import { AllSettled, Transfers, transfersLeft } from "@/components/transfers";
import { formatInstant } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { myGroup, payeeMethods } from "@/server/queries";

export const metadata = { title: "Resolver grupo" };

export default async function SettleGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { group, myKey } = await myGroup((await params).id);
  const { plan, payments, settlements } = group;
  const people = new Map(group.people.map((p) => [p.key, p]));
  const nameByMember = new Map(group.people.flatMap((p) => p.memberIds.map((id) => [id, p.name])));
  const nameOf = (key: string) => people.get(key)!.name;
  const hasExpenses = group.ledgers.some((ledger) => ledger.expenses.length > 0);
  const ledgersOpen = group.ledgers.some((ledger) => ledger.plan.length > 0);
  const sum = group.ledgers.length === 1 ? "" : `Sumamos las ${group.ledgers.length} cuentas del grupo. `;

  return (
    <div className="stack narrow">
      <Link className="back" href={`/grupos/${group.id}`}><Icon name="back" />{group.name}</Link>
      <div>
        <h1>Resolver {group.name}</h1>
        {plan.length > 0 && <p className="secondary">{sum}{transfersLeft(plan.length)}</p>}
      </div>
      {plan.length === 0 && (
        <AllSettled title={hasExpenses ? "Todos están en cero" : "Aún no hay gastos"}>
          <p className="secondary">
            {!hasExpenses ? "Cuando registren gastos, aquí verás quién le paga a quién."
              : ledgersOpen ? "Las cuentas se compensan entre sí, así que nadie tiene que pagar. Solo falta dejarlas en cero."
                : "El grupo y todas sus cuentas están resueltos."}
          </p>
          {ledgersOpen && <ActionButton className="button" action={closeGroup.bind(null, group.id)}>Dejar las cuentas en cero</ActionButton>}
        </AllSettled>
      )}
      <Transfers plan={plan} me={myKey} nameOf={nameOf}
        methods={await payeeMethods(plan, myKey, (key) => people.get(key)?.userId)}
        onPaid={(t) => markGroupPaid.bind(null, group.id, t.from, t.to, t.amount)} />
      {payments.length > 0 && (
        <section className="section">
          <h2>Ya pagadas</h2>
          <ul className="card list">
            {payments.map((p) => (
              <li key={p.id} className="row">
                <span className="grow"><span>{nameByMember.get(p.from)} le pagó a {nameByMember.get(p.to)}</span><span className="secondary">{formatMoney(p.amount)}</span></span>
                <ActionButton className="link" action={undoGroupPayment.bind(null, group.id, p.id)}>Deshacer</ActionButton>
              </li>
            ))}
          </ul>
        </section>
      )}
      {settlements.map((settlement) => (
        <section key={settlement.id} className="section">
          <div className="bar">
            <h2>Resuelto el {formatInstant(settlement.createdAt)}</h2>
            <ActionButton className="link" action={reopenGroup.bind(null, group.id, settlement.id)}>Volver a abrir</ActionButton>
          </div>
          <ul className="card list">
            {settlement.payments.map((p) => (
              <li key={p.id} className="row">
                <span className="grow">{nameByMember.get(p.from)} le pagó a {nameByMember.get(p.to)}</span><span className="money">{formatMoney(p.amount)}</span>
              </li>
            ))}
            {settlement.payments.length === 0 && <li className="row secondary">Las cuentas se compensaron, sin transferencias.</li>}
          </ul>
        </section>
      ))}
    </div>
  );
}
