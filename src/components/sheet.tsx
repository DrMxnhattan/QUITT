"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import type { Result } from "@/app/actions";

type Props = {
  title: string;
  submitLabel?: string;
  onSubmit: () => Promise<Result>;
  /** Shown as a separate button that asks for confirmation. */
  remove?: { label: string; confirm: string; run: () => Promise<Result> };
  onClose: () => void;
  children: ReactNode;
};

/** A window on computers and a sheet from the bottom on phones. It closes when the change succeeds. */
export function Sheet({ title, submitLabel = "Guardar", onSubmit, remove, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  const run = (action: () => Promise<Result>) => startTransition(async () => {
    setError(undefined);
    try {
      const result = await action();
      // An action that moves to another page returns nothing.
      if (result?.error) setError(result.error);
      else onClose();
    } catch (cause) {
      if (cause instanceof Error && "digest" in cause && String(cause.digest).startsWith("NEXT_")) throw cause;
      setError("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.");
    }
  });

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby={titleId} onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); if (!pending) run(onSubmit); }}>
        <div className="sheet-bar">
          <button type="button" onClick={onClose}>Cancelar</button>
          <h2 id={titleId}>{title}</h2>
          <button type="submit" disabled={pending}>{submitLabel}</button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {children}
        {remove && (
          <button type="button" className="button danger" disabled={pending}
            onClick={() => (confirming ? run(remove.run) : setConfirming(true))}>
            {confirming ? remove.confirm : remove.label}
          </button>
        )}
      </form>
    </dialog>
  );
}
