"use client";

import { useState } from "react";
import { addPaymentMethod, deletePaymentMethod, preferPaymentMethod } from "@/app/actions";
import { PAYMENT_TYPES, isInPerson, type PaymentType } from "@/lib/payment-types";
import type { PaymentMethod } from "@/server/payment-methods";
import { ActionButton } from "./action-button";
import { Sheet } from "./sheet";

const HINTS: Record<PaymentType, string> = {
  "Llave Bre-B": "Tu celular, correo, documento o llave con @",
  "Nequi": "Número de celular",
  "Daviplata": "Número de celular",
  "Cuenta bancaria": "Banco, tipo y número de cuenta",
  "Enlace de pago": "https://",
  "Datáfono": "Por ejemplo, débito y crédito",
  "Efectivo": "Por ejemplo, solo en persona",
};

export function PaymentMethods({ methods }: { methods: PaymentMethod[] }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<PaymentType>("Llave Bre-B");
  const [detail, setDetail] = useState("");
  const start = () => { setType("Llave Bre-B"); setDetail(""); setOpen(true); };
  return (
    <>
      {methods.length > 0 && (
        <ul className="card list">
          {methods.map((method) => (
            <li key={method.id} className="row wrap">
              <span className="grow">
                <span className="strong">{method.type}</span>
                <span className="secondary">{method.detail || "En persona"}</span>
              </span>
              {method.preferred
                ? <span className="secondary positive">Preferida</span>
                : <ActionButton className="link" action={() => preferPaymentMethod(method.id)}>Preferir</ActionButton>}
              <ActionButton className="link negative" label={`Quitar ${method.type}`} action={() => deletePaymentMethod(method.id)}>Quitar</ActionButton>
            </li>
          ))}
        </ul>
      )}
      <button className="button quiet" onClick={start}>Agregar opción de pago</button>
      {open && (
        <Sheet title="Opción de pago" onClose={() => setOpen(false)} onSubmit={() => addPaymentMethod(type, detail)}>
          <fieldset className="field">
            <legend>Tipo</legend>
            <div className="chips">
              {PAYMENT_TYPES.map((option) => (
                <label key={option} className="chip">
                  <input type="radio" name="type" checked={type === option} onChange={() => setType(option)} />{option}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor="method-detail">{isInPerson(type) ? "Nota (opcional)" : "Dato para pagarte"}</label>
            <input className="input" id="method-detail" value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={200}
              required={!isInPerson(type)} placeholder={HINTS[type]} autoComplete="off" />
            <p className="secondary">Nunca escribas claves, códigos de seguridad ni el número de una tarjeta.</p>
          </div>
        </Sheet>
      )}
    </>
  );
}
