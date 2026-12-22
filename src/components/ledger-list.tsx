import Link from "next/link";
import { formatMoney } from "@/lib/money";
import type { Ledger } from "@/server/ledgers";
import { Balance, balanceWord } from "./balance";

export function LedgerList({ ledgers }: { ledgers: (Ledger & { myBalance: number })[] }) {
  return (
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
              <span className="end"><Balance amount={ledger.myBalance} /><span className="secondary">{ledger.canEdit ? balanceWord(ledger.myBalance) : "No participas"}</span></span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
