"use client";

import { useState } from "react";
import { deleteExpense, saveExpense } from "@/app/actions";
import { splitEqually } from "@/lib/balances";
import { formatMoney, parseMoney } from "@/lib/money";
import { ReceiptField, type ReceiptChoice } from "./receipt-field";
import type { Expense, Member } from "@/server/ledgers";
import { Sheet } from "./sheet";

type Props = { ledgerId: string; members: Member[]; myId: string | null; today: string; expense?: Expense; onClose: () => void };

export function ExpenseSheet({ ledgerId, members, myId, today, expense, onClose }: Props) {
  const [title, setTitle] = useState(expense?.title ?? "");
  const [amount, setAmount] = useState(expense?.amount ?? 0);
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? today);
  const [payerId, setPayerId] = useState(expense?.payerId ?? myId ?? members[0]!.id);
  const [chosen, setChosen] = useState(() => new Set(expense ? expense.shares.map((s) => s.memberId) : members.map((m) => m.id)));

  const [receipt, setReceipt] = useState<ReceiptChoice>("keep");

  const participantIds = members.map((m) => m.id).filter((id) => chosen.has(id));
  const shares = new Map(participantIds.length ? splitEqually(amount, participantIds).map((s) => [s.memberId, s.amount]) : []);
  const toggle = (id: string) => setChosen((old) => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next; });
  const nameOf = (m: Member) => (m.id === myId ? "Yo" : m.name);

  const save = () => {
    let change: FormData | "keep" | "remove";
    if (receipt instanceof File) {
      change = new FormData();
      change.set("receipt", receipt);
    } else change = receipt;
    return saveExpense(ledgerId, expense?.id ?? null, { title, amount, payerId, participantIds, spentOn }, change);
  };

  return (
    <Sheet title={expense ? "Editar gasto" : "Nuevo gasto"} onClose={onClose}
      onSubmit={save}
      extras={expense && [{ label: "Eliminar gasto", confirm: "Toca otra vez para eliminarlo", run: () => deleteExpense(ledgerId, expense.id) }]}>
      <div className="field">
        <label htmlFor="expense-title">Concepto</label>
        <input className="input" id="expense-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required placeholder="Por ejemplo, Almuerzo" />
      </div>
      <div className="field">
        <label htmlFor="expense-amount">Valor en pesos</label>
        <input className="input amount" id="expense-amount" inputMode="numeric" required placeholder="0"
          value={amount ? formatMoney(amount).slice(2) : ""} onChange={(e) => setAmount(parseMoney(e.target.value))} />
      </div>
      <div className="field">
        <label htmlFor="expense-date">Fecha</label>
        <input className="input" id="expense-date" type="date" value={spentOn} onChange={(e) => setSpentOn(e.target.value)} required />
      </div>
      <fieldset className="field">
        <legend>Pagó</legend>
        <div className="chips">
          {members.map((m) => (
            <label key={m.id} className="chip">
              <input type="radio" name="payer" checked={payerId === m.id} onChange={() => setPayerId(m.id)} />{nameOf(m)}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>¿Quién participó?</legend>
        <ul className="list">
          {members.map((m) => (
            <li key={m.id}>
              <label className="row">
                <input className="check" type="checkbox" checked={chosen.has(m.id)} onChange={() => toggle(m.id)} />
                <span className="grow">{nameOf(m)}</span>
                <span className="secondary money">{chosen.has(m.id) ? formatMoney(shares.get(m.id) ?? 0) : "No participa"}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <ReceiptField current={expense?.receipt ?? null} choice={receipt} onChange={setReceipt} />
    </Sheet>
  );
}
