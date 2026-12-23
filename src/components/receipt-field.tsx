"use client";

import { useRef, useState } from "react";
import { MAX_RECEIPT_BYTES, RECEIPT_TYPES, TOO_LARGE, WRONG_TYPE } from "@/lib/receipts";

/** A new file, or what to do with the one already saved. */
export type ReceiptChoice = File | "keep" | "remove";

/** `href` opens the file already saved, whose name is `current`. */
type Props = { label?: string; view?: string; current: string | null; href?: string; choice: ReceiptChoice; onChange: (choice: ReceiptChoice) => void };

export function ReceiptField({ label = "Soporte (opcional)", view = "Ver soporte", current, href, choice, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const name = choice instanceof File ? choice.name : choice === "keep" ? current : null;

  const pick = (file: File | undefined) => {
    if (!file) return;
    const problem = file.size > MAX_RECEIPT_BYTES ? TOO_LARGE : !RECEIPT_TYPES.some((type) => type === file.type) ? WRONG_TYPE : undefined;
    setError(problem);
    if (!problem) onChange(file);
  };

  return (
    <div className="field" role="group" aria-labelledby="receipt-label">
      <span className="secondary" id="receipt-label">{label}</span>
      <input ref={input} className="file" type="file" accept={RECEIPT_TYPES.join(",")} aria-label={label === "Comprobante" ? "Archivo del comprobante" : "Archivo de soporte"}
        onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ""; }} />
      {name && <p className="strong">{name}</p>}
      <div className="actions">
        {current && choice === "keep" && <a className="button quiet" href={href} target="_blank">{view}</a>}
        <button type="button" className="button quiet" onClick={() => input.current?.click()}>{name ? "Cambiar archivo" : "Adjuntar archivo"}</button>
        {name && <button type="button" className="link negative" onClick={() => { setError(undefined); onChange(current ? "remove" : "keep"); }}>Quitar</button>}
      </div>
      {error ? <p className="error" role="alert">{error}</p> : <p className="secondary">Foto o PDF, máximo 3 MB.</p>}
    </div>
  );
}
