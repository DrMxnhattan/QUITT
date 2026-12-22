"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { Result } from "@/app/actions";

export function ActionButton({ action, className, children }: { action: () => Promise<Result>; className: string; children: ReactNode }) {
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
      <button className={className} disabled={pending} onClick={run}>{children}</button>
    </>
  );
}
