import type { ReactNode } from "react";
import type { Result } from "@/app/actions";
import type { Transfer } from "@/lib/balances";
import { isInPerson } from "@/lib/payment-types";
import { formatMoney } from "@/lib/money";
import type { PaymentMethod } from "@/server/payment-methods";
import { ActionButton } from "./action-button";
import { CopyButton } from "./copy-button";
import { Icon } from "./icon";

type Props = {
  plan: Transfer[];
  /** The reader's own id among those that `plan` uses. */
  me: string | null;
  nameOf: (id: string) => string;
  /** Payment details of the people the reader has to pay. */
  methods: Map<string, PaymentMethod[]>;
  onPaid?: (transfer: Transfer) => () => Promise<Result>;
};

export function Transfers({ plan, me, nameOf, methods, onPaid }: Props) {
  const mineFirst = plan.toSorted((a, b) => Number(b.from === me) - Number(a.from === me));
  return mineFirst.map((transfer) => {
    const { from, to, amount } = transfer;
    const mine = from === me;
    const options = methods.get(to) ?? [];
    return (
      <section key={`${from}-${to}-${amount}`} className="card padded section">
        <div className="bar">
          <p className="strong">{mine ? `Le pagas a ${nameOf(to)}` : to === me ? `${nameOf(from)} te paga` : `${nameOf(from)} le paga a ${nameOf(to)}`}</p>
          <p className="money">{formatMoney(amount)}</p>
        </div>
        {mine && options.length === 0 && <p className="secondary">{nameOf(to)} aún no tiene opciones de pago guardadas.</p>}
        {mine && options.length > 0 && (
          <ul className="list inset" aria-label={`Opciones de pago de ${nameOf(to)}`}>
            {options.map((option) => (
              <li key={option.id} className="row">
                <span className="grow">
                  <span className="strong">{option.type}{option.preferred && options.length > 1 ? ", preferida" : ""}</span>
                  <span className="secondary">{option.detail || "En persona"}</span>
                </span>
                {!isInPerson(option.type) && <CopyButton text={option.detail} label={`Copiar ${option.type}`} />}
              </li>
            ))}
          </ul>
        )}
        {onPaid && (
          <ActionButton className={mine ? "button" : "button quiet"} action={onPaid(transfer)}>
            {mine ? "Ya pagué" : to === me ? "Ya me pagó" : "Marcar como pagada"}
          </ActionButton>
        )}
      </section>
    );
  });
}

export function AllSettled({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card padded section centered">
      <span className="positive"><Icon name="done" size={52} /></span>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export const transfersLeft = (n: number) =>
  `${n === 1 ? "Falta 1 transferencia" : `Faltan ${n} transferencias`} para que todos queden en cero.`;
