"use client";

import { useState } from "react";
import { createRecurringLedger, deleteRecurring, saveRecurring } from "@/app/actions";
import { FREQUENCIES, type Frequency } from "@/lib/dates";
import { formatMoney, parseMoney } from "@/lib/money";
import type { Member, Recurring } from "@/server/ledgers";
import { Sheet } from "./sheet";
import { EQUAL, SplitFields, finishSplit, startSplit } from "./split-fields";

export type LedgerChoice = { id: string; name: string; members: Member[]; myId: string | null };

type Props = {
  ledgers: LedgerChoice[];
  /** Fixes the ledger. Without it, the person picks one or makes a new one. */
  ledgerId?: string;
  item?: Recurring;
  today: string;
  onClose: () => void;
};

export function RecurringSheet({ ledgers, ledgerId: fixedLedger, item, today, onClose }: Props) {
  const [ledgerId, setLedgerId] = useState(fixedLedger ?? null);
  const ledger = ledgers.find((l) => l.id === ledgerId);
  const everyone = (l?: LedgerChoice) => l?.members.map((m) => m.id) ?? [];
  const usualPayer = (l?: LedgerChoice) => l?.myId ?? l?.members[0]?.id ?? "";

  const [title, setTitle] = useState(item?.title ?? "");
  const [amount, setAmount] = useState(item?.amount ?? 0);
  const [frequency, setFrequency] = useState<Frequency>(item?.frequency ?? "monthly");
  const [nextDue, setNextDue] = useState(item?.nextDue ?? "");
  const [people, setPeople] = useState("");
  const [payerId, setPayerId] = useState(item?.payerId ?? usualPayer(ledger));
  const [participantIds, setParticipantIds] = useState(item?.shares.map((s) => s.memberId) ?? everyone(ledger));
  const [split, setSplit] = useState(() => startSplit(item));

  const pickLedger = (next?: LedgerChoice) => {
    setLedgerId(next?.id ?? null);
    setPayerId(usualPayer(next));
    setParticipantIds(everyone(next));
    setSplit(EQUAL);
  };
  const save = () => {
    const input = { title, amount, frequency, nextDue };
    return ledger
      ? saveRecurring(ledger.id, item?.id ?? null, { ...input, payerId, ...finishSplit(ledger.members, amount, participantIds, split) })
      : createRecurringLedger(people.split(/[,\n]/).map((p) => p.trim()).filter(Boolean), input);
  };

  return (
    <Sheet title={item ? "Editar pago periódico" : "Pago periódico"} onClose={onClose} onSubmit={save}
      extras={item && ledger && [{ label: "Eliminar pago periódico", confirm: "No habrá más cobros. Toca otra vez", run: () => deleteRecurring(ledger.id, item.id) }]}>
      <div className="field">
        <label htmlFor="recurring-title">Concepto</label>
        <input className="input" id="recurring-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required placeholder="Por ejemplo, Plan de música" />
      </div>
      <div className="field">
        <label htmlFor="recurring-amount">Valor de cada cobro, en pesos</label>
        <input className="input amount" id="recurring-amount" inputMode="numeric" required placeholder="0"
          value={amount ? formatMoney(amount).slice(2) : ""} onChange={(e) => setAmount(parseMoney(e.target.value))} />
      </div>
      <fieldset className="field">
        <legend>Se repite</legend>
        <div className="chips">
          {(Object.keys(FREQUENCIES) as Frequency[]).map((key) => (
            <label key={key} className="chip"><input type="radio" name="frequency" checked={frequency === key} onChange={() => setFrequency(key)} />{FREQUENCIES[key]}</label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="recurring-due">Próximo cobro</label>
        <input className="input" id="recurring-due" type="date" min={today} value={nextDue} onChange={(e) => setNextDue(e.target.value)} required />
      </div>
      {!fixedLedger && ledgers.length > 0 && (
        <fieldset className="field">
          <legend>¿En qué quitt va?</legend>
          <div className="chips">
            <label className="chip"><input type="radio" name="ledger" checked={!ledger} onChange={() => pickLedger()} />Quitt nuevo</label>
            {ledgers.map((l) => (
              <label key={l.id} className="chip"><input type="radio" name="ledger" checked={ledgerId === l.id} onChange={() => pickLedger(l)} />{l.name}</label>
            ))}
          </div>
        </fieldset>
      )}
      {ledger ? (
        <SplitFields key={ledger.id} future members={ledger.members} myId={ledger.myId} amount={amount} payerId={payerId} onPayer={setPayerId}
          participantIds={participantIds} onParticipants={setParticipantIds} split={split} onSplit={setSplit} />
      ) : (
        <div className="field">
          <label htmlFor="recurring-people">¿Con quiénes lo compartes? Separa los nombres con comas</label>
          <input className="input" id="recurring-people" value={people} onChange={(e) => setPeople(e.target.value)} required placeholder="Laura, Andrés" />
          <p className="secondary">Tú haces el pago y se divide entre todos. Después lo puedes cambiar.</p>
        </div>
      )}
    </Sheet>
  );
}
