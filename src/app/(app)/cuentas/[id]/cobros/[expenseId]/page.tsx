import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { SharePayments } from "@/components/share-payments";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { myLedger } from "@/server/queries";

export const metadata = { title: "Pagos de cada persona" };

/** Who already paid their part of one charge of a recurring expense. */
export default async function ChargePage({ params }: { params: Promise<{ id: string; expenseId: string }> }) {
  const { id, expenseId } = await params;
  const { ledger, myId } = await myLedger(id);
  const expense = ledger.expenses.find((e) => e.id === expenseId);
  if (!expense) notFound();
  const names = new Map(ledger.members.map((m) => [m.id, m.name]));
  const rows = expense.shares.filter((s) => s.memberId !== expense.payerId).map(({ memberId, amount }) => ({
    memberId, amount, name: names.get(memberId)!, isMe: memberId === myId,
    paid: ledger.payments.find((p) => p.expenseId === expense.id && p.from === memberId)?.amount ?? null,
    receipt: expense.transferReceipts.find((r) => r.memberId === memberId) ?? null,
    suggestPaid: (ledger.balances[memberId] ?? 0) < 0,
  }));
  return (
    <div className="stack narrow">
      <Link className="back" href={`/cuentas/${ledger.id}`}><Icon name="back" />{ledger.name}</Link>
      <div>
        <h1>{expense.title}</h1>
        <p className="secondary">Cobro del {formatDate(expense.spentOn)} por {formatMoney(expense.amount)}</p>
      </div>
      <section className="section">
        <h2>Pagos de cada persona</h2>
        <div className="card">
          <SharePayments past ledgerId={ledger.id} charge={{ expenseId: expense.id }} canEdit={ledger.canEdit} rows={rows}
            payer={{ name: names.get(expense.payerId)!, isMe: expense.payerId === myId, amount: expense.shares.find((s) => s.memberId === expense.payerId)?.amount ?? null }} />
        </div>
        <p className="secondary">Los pagos que marcas aquí cambian los saldos. Si alguien ya pagó desde «Resolver», sube solo el comprobante.</p>
      </section>
      {expense.receipt && <a className="button quiet" href={`/soportes/${expense.id}`} target="_blank">Ver soporte del gasto</a>}
    </div>
  );
}
