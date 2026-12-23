"use client";

import { useState } from "react";
import { deleteExpense, saveExpense } from "@/app/actions";
import { formatMoney, parseMoney } from "@/lib/money";
import { ReceiptField, type ReceiptChoice } from "./receipt-field";
import type { Expense, Member } from "@/server/ledgers";
import { Sheet } from "./sheet";
import { SplitFields, finishSplit, startSplit } from "./split-fields";

type Props = { ledgerId: string; members: Member[]; myId: string | null; today: string; expense?: Expense; onClose: () => void };

export function ExpenseSheet({ ledgerId, members, myId, today, expense, onClose }: Props) {
  const [title, setTitle] = useState(expense?.title ?? "");
  const [amount, setAmount] = useState(expense?.amount ?? 0);
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? today);
  const [payerId, setPayerId] = useState(expense?.payerId ?? myId ?? members[0]!.id);
  const [participantIds, setParticipantIds] = useState(() => (expense ? expense.shares.map((s) => s.memberId) : members.map((m) => m.id)));
  const [split, setSplit] = useState(() => startSplit(expense));
  const [receipt, setReceipt] = useState<ReceiptChoice>("keep");

  const save = () => {
    let change: FormData | "keep" | "remove";
    if (receipt instanceof File) {
      change = new FormData();
      change.set("receipt", receipt);
    } else change = receipt;
    return saveExpense(ledgerId, expense?.id ?? null, { title, amount, payerId, spentOn, ...finishSplit(members, amount, participantIds, split) }, change);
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
      <SplitFields members={members} myId={myId} amount={amount} payerId={payerId} onPayer={setPayerId} participantIds={participantIds} onParticipants={setParticipantIds}
        split={split} onSplit={setSplit} />
      <ReceiptField current={expense?.receipt ?? null} href={expense && `/soportes/${expense.id}`} choice={receipt} onChange={setReceipt} />
    </Sheet>
  );
}
