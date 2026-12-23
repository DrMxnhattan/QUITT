"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { setReminders } from "@/app/actions";
import { FREQUENCIES, daysBetween, formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { DAYS_BEFORE, dueWord } from "@/lib/notices";
import type { Recurring } from "@/server/ledgers";
import type { PaymentMethod } from "@/server/payment-methods";
import { PayOptions } from "./pay-options";
import { RecurringSheet, type LedgerChoice } from "./recurring-sheet";
import { SharePayments } from "./share-payments";

/** The other charges are in the ledger, with the rest of its expenses. */
const SHOWN = 12;

export type PastCharge = { id: string; spentOn: string; amount: number; receipts: number };

type Props = {
  item: Recurring; ledger: LedgerChoice; today: string;
  /** Those already made, newest first. */
  charges: PastCharge[];
  /** How to pay the payer. Only there while the reader owes their part. */
  payOptions: PaymentMethod[] | null;
};

export function RecurringCard({ item, ledger, today, charges, payOptions }: Props) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();
  const [reminders, showReminders] = useOptimistic(item.reminders);

  const names = new Map(ledger.members.map((m) => [m.id, m.name]));
  const advances = new Map(item.advances.map((a) => [a.memberId, a.amount]));
  const waiting = item.shares.filter((s) => s.memberId !== item.payerId && !advances.has(s.memberId));
  const list = new Intl.ListFormat("es").format(waiting.map((s) => (s.memberId === ledger.myId ? "tú" : names.get(s.memberId)!)));

  const flip = () => startTransition(async () => {
    showReminders(!reminders);
    setError((await setReminders(ledger.id, item.id, !reminders)).error);
  });

  return (
    <section className="card" id={item.id} aria-label={item.title}>
      <div className="part section">
        <div className="bar"><h2>{item.title}</h2><span className="money">{formatMoney(item.amount)}</span></div>
        <p className="secondary">
          {FREQUENCIES[item.frequency]}. Se cobra {dueWord(daysBetween(today, item.nextDue), item.nextDue)}, en el quitt <Link className="positive" href={`/cuentas/${ledger.id}`}>{ledger.name}</Link>.
        </p>
        <p className={`pill${waiting.length ? "" : " done"}`}>{waiting.length ? `Por pagar: ${list}` : "Nadie debe nada de este cobro"}</p>
      </div>
      <SharePayments ledgerId={ledger.id} charge={{ recurringId: item.id, due: item.nextDue }}
        payer={{ name: names.get(item.payerId)!, isMe: item.payerId === ledger.myId, amount: item.shares.find((s) => s.memberId === item.payerId)?.amount ?? null }}
        rows={item.shares.filter((s) => s.memberId !== item.payerId).map(({ memberId, amount }) => ({
          memberId, amount, name: names.get(memberId)!, isMe: memberId === ledger.myId, paid: advances.get(memberId) ?? null,
          receipt: item.transferReceipts.find((r) => r.memberId === memberId) ?? null, suggestPaid: true,
        }))} />
      {!item.shares.some((s) => s.memberId === item.payerId) && <p className="part secondary">{names.get(item.payerId)} hace el pago.</p>}
      {payOptions && <div className="part section"><p className="strong">Cómo pagarle a {names.get(item.payerId)}</p><PayOptions name={names.get(item.payerId)!} options={payOptions} /></div>}
      {charges.length > 0 && (
        <details className="guide past">
          <summary>Cobros anteriores ({charges.length})</summary>
          <ul className="list">
            {charges.slice(0, SHOWN).map((charge) => (
              <li key={charge.id}>
                <Link className="row" href={`/cuentas/${ledger.id}/cobros/${charge.id}`}>
                  <span className="grow">
                    <span>{formatDate(charge.spentOn)}</span>
                    <span className="secondary">{charge.receipts === 0 ? "Sin comprobantes" : charge.receipts === 1 ? "1 comprobante" : `${charge.receipts} comprobantes`}</span>
                  </span>
                  <span className="money">{formatMoney(charge.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {charges.length > SHOWN && <Link className="link receipt" href={`/cuentas/${ledger.id}`}>Ver los demás en el quitt</Link>}
        </details>
      )}
      <div className="part section">
        <label className="bar">
          <span className="grow"><span className="strong">Avisos</span><span className="secondary">Desde {DAYS_BEFORE} días antes, y después si alguien queda debiendo</span></span>
          <input className="switch" type="checkbox" role="switch" checked={reminders} onChange={flip} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div><button className="link" onClick={() => setEditing(true)}>Editar</button></div>
      </div>
      {editing && <RecurringSheet ledgers={[ledger]} ledgerId={ledger.id} item={item} charged={charges.map((c) => c.spentOn)} today={today} onClose={() => setEditing(false)} />}
    </section>
  );
}
