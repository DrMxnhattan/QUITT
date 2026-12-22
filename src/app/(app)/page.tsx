import Link from "next/link";
import { Balance, balanceWord } from "@/components/balance";
import { NewLedger } from "@/components/new-ledger";
import { formatMoney } from "@/lib/money";
import { myLedgers } from "@/server/queries";

export default async function HomePage() {
  const ledgers = await myLedgers();
  const total = ledgers.reduce((sum, ledger) => sum + ledger.myBalance, 0);
  return (
    <div className="stack">
      <div className="bar"><h1>Inicio</h1><NewLedger /></div>
      {ledgers.length === 0 ? (
        <section className="card padded section">
          <h2>Crea tu primera cuenta</h2>
          <p className="secondary">Ponle un nombre, escribe quiénes participan y empieza a registrar gastos.</p>
        </section>
      ) : (
        <>
          <section className="card padded">
            <p className="secondary">Tu saldo total</p>
            <p><Balance amount={total} large /></p>
            <p className="secondary">{total > 0 ? "A tu favor" : total < 0 ? "Por pagar" : "Estás en cero"}</p>
          </section>
          <section className="section">
            <h2>Cuentas</h2>
            <ul className="card list">
              {ledgers.map((ledger) => {
                const people = ledger.members.length;
                const spent = ledger.expenses.reduce((sum, e) => sum + e.amount, 0);
                return (
                  <li key={ledger.id}>
                    <Link className="row" href={`/cuentas/${ledger.id}`}>
                      <span className="grow">
                        <span className="strong">{ledger.name}</span>
                        <span className="secondary">{people} {people === 1 ? "persona" : "personas"}, {formatMoney(spent)} en gastos</span>
                      </span>
                      <span className="end"><Balance amount={ledger.myBalance} /><span className="secondary">{balanceWord(ledger.myBalance)}</span></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
