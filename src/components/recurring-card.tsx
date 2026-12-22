"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { setAdvance, setReminders } from "@/app/actions";
import { FREQUENCIES, daysBetween, formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { DAYS_BEFORE, dueWord } from "@/lib/notices";
import type { Recurring } from "@/server/ledgers";
import type { PaymentMethod } from "@/server/payment-methods";
import { ActionButton } from "./action-button";
import { PayOptions } from "./pay-options";
import { RecurringSheet, type LedgerChoice } from "./recurring-sheet";

type Props = {
  item: Recurring; ledger: LedgerChoice; today: string;
  /** How to pay the payer. Only there while the reader owes their part. */
  payOptions: PaymentMethod[] | null;
};

export function RecurringCard({ item, ledger, today, payOptions }: Props) {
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
          {FREQUENCIES[item.frequency]}. Se cobra {dueWord(daysBetween(today, item.nextDue), item.nextDue)}, en la cuenta <Link className="positive" href={`/cuentas/${ledger.id}`}>{ledger.name}</Link>.
        </p>
        <p className={`pill${waiting.length ? "" : " done"}`}>{waiting.length ? `Por pagar: ${list}` : "Nadie debe nada de este cobro"}</p>
      </div>
      <ul className="list">
        {item.shares.map(({ memberId, amount }) => {
          const paid = advances.get(memberId);
          const isPayer = memberId === item.payerId;
          const name = memberId === ledger.myId ? "Tú" : names.get(memberId)!;
          return (
            <li key={memberId} className="row">
              <span className="grow">
                <span>{name}</span>
                <span className="secondary">{isPayer ? `Hace el pago, su parte es ${formatMoney(amount)}` : paid === undefined ? `Debe ${formatMoney(amount)}` : `Pagó ${formatMoney(paid)}`}</span>
              </span>
              {!isPayer && (
                <ActionButton className="link" label={`${paid === undefined ? "Marcar pago de" : "Deshacer pago de"} ${names.get(memberId)}`}
                  action={() => setAdvance(ledger.id, item.id, memberId, item.nextDue, paid === undefined)}>
                  {paid === undefined ? "Ya pagó" : "Deshacer"}
                </ActionButton>
              )}
            </li>
          );
        })}
      </ul>
      {!item.shares.some((s) => s.memberId === item.payerId) && <p className="part secondary">{names.get(item.payerId)} hace el pago.</p>}
      {payOptions && <div className="part section"><p className="strong">Cómo pagarle a {names.get(item.payerId)}</p><PayOptions name={names.get(item.payerId)!} options={payOptions} /></div>}
      <div className="part section">
        <label className="bar">
          <span className="grow"><span className="strong">Avisos</span><span className="secondary">Desde {DAYS_BEFORE} días antes, y después si alguien queda debiendo</span></span>
          <input className="switch" type="checkbox" role="switch" checked={reminders} onChange={flip} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div><button className="link" onClick={() => setEditing(true)}>Editar</button></div>
      </div>
      {editing && <RecurringSheet ledgers={[ledger]} ledgerId={ledger.id} item={item} today={today} onClose={() => setEditing(false)} />}
    </section>
  );
}
