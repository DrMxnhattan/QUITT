import { splitEqually } from "@/lib/balances";
import { formatMoney, parseMoney } from "@/lib/money";
import { MAX_PARTS, SPLIT_MODES, fillAmounts, splitByParts, type Split, type SplitMode } from "@/lib/split";
import type { Expense, Member } from "@/server/ledgers";

/** How an expense is split while somebody edits it. */
export type SplitDraft = {
  mode: SplitMode;
  /** Only of those who do not count once. */
  parts: Record<string, number>;
  /** Only of those with an amount that somebody typed. The others share what is left. */
  amounts: Record<string, number>;
};

type Props = {
  members: Member[]; myId: string | null; amount: number;
  payerId: string; onPayer: (id: string) => void;
  participantIds: string[]; onParticipants: (ids: string[]) => void;
  /** Without it, the parts are always equal. */
  split?: SplitDraft; onSplit?: (split: SplitDraft) => void;
  /** For an expense still to come. */
  future?: boolean;
};

const MODES: Record<SplitMode, string> = { equal: "A partes iguales", parts: "Por partes", amounts: "Por importes" };
const EQUAL: SplitDraft = { mode: "equal", parts: {}, amounts: {} };

// In the ledger's order, as the server does, so the leftover pesos show on the same people.
const inOrder = (members: Member[], ids: string[]) => members.map((m) => m.id).filter((id) => ids.includes(id));

export function startSplit(expense?: Expense): SplitDraft {
  if (!expense) return EQUAL;
  const { split: mode, shares } = expense;
  return {
    mode,
    parts: Object.fromEntries(shares.flatMap((s) => (s.parts === null ? [] : [[s.memberId, s.parts]]))),
    amounts: mode === "amounts" ? Object.fromEntries(shares.map((s) => [s.memberId, s.amount])) : {},
  };
}

function calculate(amount: number, chosen: string[], { mode, parts, amounts }: SplitDraft) {
  if (chosen.length === 0) return [];
  if (mode === "parts") return splitByParts(amount, chosen.map((memberId) => ({ memberId, parts: parts[memberId] ?? 1 })));
  return mode === "amounts" ? fillAmounts(amount, chosen, amounts) : splitEqually(amount, chosen);
}

/** What to save. */
export function finishSplit(members: Member[], amount: number, participantIds: string[], draft: SplitDraft): Split {
  const chosen = inOrder(members, participantIds);
  const values = draft.mode === "parts" ? chosen.map((id) => [id, draft.parts[id] ?? 1])
    : draft.mode === "amounts" ? calculate(amount, chosen, draft).map((s) => [s.memberId, s.amount]) : [];
  return { participantIds: chosen, mode: draft.mode, values: Object.fromEntries(values) };
}

/** Who pays, who takes part, and how much each one's part is. */
export function SplitFields({ members, myId, amount, payerId, onPayer, participantIds, onParticipants, split = EQUAL, onSplit, future = false }: Props) {
  const chosen = inOrder(members, participantIds);
  const shares = new Map(calculate(amount, chosen, split).map((s) => [s.memberId, s.amount]));
  const nameOf = (m: Member) => (m.id === myId ? "Yo" : m.name);
  const left = amount - [...shares.values()].reduce((sum, share) => sum + share, 0);

  const without = (values: Record<string, number>, id: string) => Object.fromEntries(Object.entries(values).filter(([key]) => key !== id));
  const add = (id: string) => { if (!shares.has(id)) onParticipants([...chosen, id]); };
  const drop = (id: string) => {
    onParticipants(chosen.filter((other) => other !== id));
    onSplit?.({ ...split, parts: without(split.parts, id), amounts: without(split.amounts, id) });
  };
  const setParts = (id: string, parts: number) => {
    if (parts === 0) return drop(id);
    add(id);
    onSplit?.({ ...split, parts: { ...split.parts, [id]: parts } });
  };
  const type = (id: string, text: string) => {
    const amounts = without(split.amounts, id);
    if (/\d/.test(text)) {
      add(id);
      amounts[id] = parseMoney(text);
    }
    onSplit?.({ ...split, amounts });
  };

  const control = (m: Member) => {
    const share = shares.get(m.id);
    if (split.mode === "amounts") {
      const own = split.amounts[m.id];
      const shown = (value: number) => formatMoney(value).slice(2);
      return (
        <input className="input share" inputMode="numeric" aria-label={`Valor de ${nameOf(m)}`}
          value={own === undefined ? "" : shown(own)} placeholder={shown(share ?? 0)} onChange={(e) => type(m.id, e.target.value)} />
      );
    }
    if (split.mode === "parts") {
      const parts = share === undefined ? 0 : split.parts[m.id] ?? 1;
      return (
        <>
          <span className="end" aria-live="polite"><span className="strong">{parts}x</span><span className="secondary money">{formatMoney(share ?? 0)}</span></span>
          <span className="stepper">
            <button type="button" aria-label={`Quitar una parte a ${nameOf(m)}`} disabled={parts === 0} onClick={() => setParts(m.id, parts - 1)}>−</button>
            <button type="button" aria-label={`Agregar una parte a ${nameOf(m)}`} disabled={parts === MAX_PARTS} onClick={() => setParts(m.id, parts + 1)}>+</button>
          </span>
        </>
      );
    }
    return null;
  };

  return (
    <>
      <fieldset className="field">
        <legend>{future ? "¿Quién hace el pago?" : "Pagó"}</legend>
        <div className="chips">
          {members.map((m) => (
            <label key={m.id} className="chip">
              <input type="radio" name="payer" checked={payerId === m.id} onChange={() => onPayer(m.id)} />{nameOf(m)}
            </label>
          ))}
        </div>
      </fieldset>
      {onSplit && (
        <div className="field" role="group" aria-labelledby="split-label">
          <span className="secondary" id="split-label">Dividir</span>
          <div className="segments fitted">
            {SPLIT_MODES.map((mode) => (
              <button key={mode} type="button" aria-pressed={split.mode === mode} onClick={() => onSplit({ ...split, mode })}>{MODES[mode]}</button>
            ))}
          </div>
        </div>
      )}
      <fieldset className="field">
        <legend>{future ? "¿Quiénes lo comparten?" : "¿Quién participó?"}</legend>
        <ul className="list">
          {members.map((m) => (
            <li key={m.id} className={split.mode === "equal" ? undefined : "share-row"}>
              <label className="row">
                <input className="check" type="checkbox" checked={shares.has(m.id)} onChange={() => (shares.has(m.id) ? drop(m.id) : add(m.id))} />
                <span className="grow">{nameOf(m)}</span>
                {split.mode === "equal" && <span className="secondary money">{shares.has(m.id) ? formatMoney(shares.get(m.id)!) : "No participa"}</span>}
              </label>
              {control(m)}
            </li>
          ))}
        </ul>
        {split.mode === "amounts" && (
          <p className={left === 0 ? "secondary" : "error"} role="status">
            {left > 0 ? `Faltan ${formatMoney(left)} por repartir.` : left < 0 ? `Los valores suman ${formatMoney(left)} más que el gasto.`
              : "Lo que dejes en blanco se reparte por igual entre esas personas."}
          </p>
        )}
      </fieldset>
    </>
  );
}
