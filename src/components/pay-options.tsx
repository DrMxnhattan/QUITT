import { isInPerson } from "@/lib/payment-types";
import type { PaymentMethod } from "@/server/payment-methods";
import { CopyButton } from "./copy-button";

export function PayOptions({ name, options }: { name: string; options: PaymentMethod[] }) {
  if (options.length === 0) return <p className="secondary">{name} aún no tiene opciones de pago guardadas.</p>;
  return (
    <ul className="list inset" aria-label={`Opciones de pago de ${name}`}>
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
  );
}
