import { splitEqually } from "@/lib/balances";
import { formatMoney } from "@/lib/money";
import type { Member } from "@/server/ledgers";

type Props = {
  members: Member[]; myId: string | null; amount: number;
  payerId: string; onPayer: (id: string) => void;
  participantIds: string[]; onParticipants: (ids: string[]) => void;
  /** For an expense still to come. */
  future?: boolean;
};

/** Who pays, who takes part, and how much each one's part is. */
export function SplitFields({ members, myId, amount, payerId, onPayer, participantIds, onParticipants, future = false }: Props) {
  // In the ledger's order, as the server does, so the leftover pesos show on the same people.
  const inOrder = (ids: string[]) => members.map((m) => m.id).filter((id) => ids.includes(id));
  const chosen = inOrder(participantIds);
  const shares = new Map(chosen.length ? splitEqually(amount, chosen).map((s) => [s.memberId, s.amount]) : []);
  const nameOf = (m: Member) => (m.id === myId ? "Yo" : m.name);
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
      <fieldset className="field">
        <legend>{future ? "¿Quiénes lo comparten?" : "¿Quién participó?"}</legend>
        <ul className="list">
          {members.map((m) => (
            <li key={m.id}>
              <label className="row">
                <input className="check" type="checkbox" checked={shares.has(m.id)}
                  onChange={() => onParticipants(shares.has(m.id) ? chosen.filter((id) => id !== m.id) : [...chosen, m.id])} />
                <span className="grow">{nameOf(m)}</span>
                <span className="secondary money">{shares.has(m.id) ? formatMoney(shares.get(m.id)!) : "No participa"}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    </>
  );
}
