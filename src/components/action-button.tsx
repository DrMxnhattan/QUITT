"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { Result } from "@/app/actions";

type Props = { action: () => Promise<Result>; className: string; label?: string; children: ReactNode };

export function ActionButton({ action, className, label, children }: Props) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = () => startTransition(async () => {
    try {
      setError((await action()).error);
    } catch {
      setError("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.");
    }
  });
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <button className={className} disabled={pending} aria-label={label} onClick={run}>{children}</button>
    </>
  );
}
