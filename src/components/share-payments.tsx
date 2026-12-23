"use client";

import { useState } from "react";
import { changeSharePart } from "@/app/actions";
import { formatMoney } from "@/lib/money";
import type { SharePart } from "@/server/share-payments";
import { ActionButton } from "./action-button";
import { ReceiptField, type ReceiptChoice } from "./receipt-field";
import { Sheet } from "./sheet";

export type ShareRow = {
  memberId: string; name: string; isMe: boolean; amount: number;
  /** What this person already gave the payer for this charge. */
  paid: number | null;
  receipt: { id: string; name: string } | null;
  /** Whether attaching the file should also mark the part as paid, unless the person says otherwise. */
  suggestPaid: boolean;
};

type Props = {
  ledgerId: string;
  charge: { recurringId: string; due: string } | { expenseId: string };
  payer: { name: string; isMe: boolean; amount: number | null };
  /** Everybody else who takes part. */
  rows: ShareRow[];
  /** For a charge already made, where the part could have been paid along with others. */
  past?: boolean;
  canEdit?: boolean;
};

/** Who already gave the payer their part of one charge, with the file that shows each transfer. */
export function SharePayments({ ledgerId, charge, payer, rows, past = false, canEdit = true }: Props) {
  const [open, setOpen] = useState<ShareRow | null>(null);
  return (
    <>
      <ul className="list">
        {payer.amount !== null && (
          <li className="row">
            <span className="grow">
              <span>{payer.isMe ? "Tú" : payer.name}</span>
              <span className="secondary">{payer.isMe ? (past ? "Hiciste" : "Haces") : past ? "Hizo" : "Hace"} el pago, {payer.isMe ? "tu" : "su"} parte es {formatMoney(payer.amount)}</span>
            </span>
          </li>
        )}
        {rows.map((row) => (
          <li key={row.memberId}>
            <div className="row">
              <span className="grow">
                <span>{row.isMe ? "Tú" : row.name}</span>
                <span className="secondary">{row.paid !== null ? `Pagó ${formatMoney(row.paid)}` : `${past ? "Su parte es" : "Debe"} ${formatMoney(row.amount)}`}</span>
              </span>
              {canEdit && (
                <ActionButton className="link" label={`${row.paid === null ? "Marcar pago de" : "Deshacer pago de"} ${row.name}`}
                  action={() => changeSharePart(ledgerId, { ...charge, memberId: row.memberId }, row.paid === null)}>
                  {row.paid === null ? "Ya pagó" : "Deshacer"}
                </ActionButton>
              )}
            </div>
            {(row.receipt || canEdit) && (
              <div className="receipt actions">
                {row.receipt && <a className="link" href={`/comprobantes/${row.receipt.id}`} target="_blank" aria-label={`Ver comprobante de ${row.name}`}>Ver comprobante</a>}
                {canEdit && (
                  <button className="link" aria-label={`${row.receipt ? "Cambiar" : "Subir"} comprobante de ${row.name}`} onClick={() => setOpen(row)}>
                    {row.receipt ? "Cambiar" : "Subir comprobante"}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {open && <ReceiptSheet ledgerId={ledgerId} part={{ ...charge, memberId: open.memberId }} row={open} payer={payer} past={past} onClose={() => setOpen(null)} />}
    </>
  );
}

type SheetProps = Pick<Props, "ledgerId" | "payer" | "past"> & { part: SharePart; row: ShareRow; onClose: () => void };

function ReceiptSheet({ ledgerId, part, row, payer, past, onClose }: SheetProps) {
  const [receipt, setReceipt] = useState<ReceiptChoice>("keep");
  const [paid, setPaid] = useState(row.suggestPaid);
  const save = async () => {
    if (receipt === "keep" && !row.receipt) return { error: "Elige el archivo del comprobante." };
    let change: FormData | "keep" | "remove";
    if (receipt instanceof File) {
      change = new FormData();
      change.set("receipt", receipt);
    } else change = receipt;
    return changeSharePart(ledgerId, part, row.paid === null && paid && receipt !== "remove" ? true : null, change);
  };
  return (
    <Sheet title={row.isMe ? "Tu comprobante" : `Comprobante de ${row.name}`} onSubmit={save} onClose={onClose}>
      <p className="secondary">La transferencia de {formatMoney(row.paid ?? row.amount)} {row.isMe ? `que le hiciste a ${payer.name}` : payer.isMe ? `que te hizo ${row.name}` : `que ${row.name} le hizo a ${payer.name}`}. La ven las mismas personas que ven este quitt.</p>
      <ReceiptField label="Comprobante" view="Ver comprobante" current={row.receipt?.name ?? null} href={row.receipt ? `/comprobantes/${row.receipt.id}` : undefined} choice={receipt} onChange={setReceipt} />
      {row.paid === null && receipt !== "remove" && (
        <label className="bar">
          <span className="grow">
            <span className="strong">Marcar su parte como pagada</span>
            {past && <span className="secondary">Apágalo si ese pago ya está registrado en «Resolver», para no contarlo dos veces.</span>}
          </span>
          <input className="switch" type="checkbox" role="switch" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
        </label>
      )}
    </Sheet>
  );
}
