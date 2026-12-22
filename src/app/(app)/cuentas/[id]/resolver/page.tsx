import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { Icon } from "@/components/icon";
import { markPaid, undoPayment } from "@/app/actions";
import type { Transfer } from "@/lib/balances";
import { formatMoney } from "@/lib/money";
import { myLedger } from "@/server/queries";

export const metadata = { title: "Resolver" };

export default async function SettlePage({ params }: { params: Promise<{ id: string }> }) {
  const { ledger, myId } = await myLedger((await params).id);
  const names = new Map(ledger.members.map((m) => [m.id, m.name]));
  const sentence = ({ from, to }: Transfer) =>
    from === myId ? `Le pagas a ${names.get(to)}` : to === myId ? `${names.get(from)} te paga` : `${names.get(from)} le paga a ${names.get(to)}`;
  const button = ({ from, to }: Transfer) => (from === myId ? "Ya pagué" : to === myId ? "Ya me pagó" : "Marcar como pagada");
  const plan = ledger.plan.toSorted((a, b) => Number(b.from === myId) - Number(a.from === myId));

  return (
    <div className="stack narrow">
      <Link className="back" href={`/cuentas/${ledger.id}`}><Icon name="back" />{ledger.name}</Link>
      <div>
        <h1>Resolver {ledger.name}</h1>
        {plan.length > 0 && (
          <p className="secondary">
            {plan.length === 1 ? "Falta 1 transferencia" : `Faltan ${plan.length} transferencias`} para que todos queden en cero.
          </p>
        )}
      </div>
      {plan.length === 0 && (
        <section className="card padded section" style={{ alignItems: "center", textAlign: "center" }}>
          <span className="positive"><Icon name="done" size={52} /></span>
          <h2>{ledger.expenses.length === 0 ? "Aún no hay gastos" : "Todos están en cero"}</h2>
          <p className="secondary">{ledger.expenses.length === 0 ? "Cuando registres gastos, aquí verás quién le paga a quién." : "La cuenta está resuelta."}</p>
        </section>
      )}
      {plan.map((t) => (
        <section key={`${t.from}-${t.to}-${t.amount}`} className="card padded section">
          <div className="bar"><p className="strong">{sentence(t)}</p><p className="money">{formatMoney(t.amount)}</p></div>
          <ActionButton className={t.from === myId ? "button" : "button quiet"} action={markPaid.bind(null, ledger.id, t.from, t.to, t.amount)}>{button(t)}</ActionButton>
        </section>
      ))}
      {ledger.payments.length > 0 && (
        <section className="section">
          <h2>Ya pagadas</h2>
          <ul className="card list">
            {ledger.payments.map((p) => (
              <li key={p.id} className="row">
                <span className="grow"><span>{names.get(p.from)} le pagó a {names.get(p.to)}</span><span className="secondary">{formatMoney(p.amount)}</span></span>
                <ActionButton className="link" action={undoPayment.bind(null, ledger.id, p.id)}>Deshacer</ActionButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
