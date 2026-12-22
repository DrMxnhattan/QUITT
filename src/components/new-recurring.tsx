"use client";

import { useState } from "react";
import { RecurringSheet, type LedgerChoice } from "./recurring-sheet";

export function NewRecurring({ ledgers, today }: { ledgers: LedgerChoice[]; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="button" onClick={() => setOpen(true)}>Nuevo pago periódico</button>
      {open && <RecurringSheet ledgers={ledgers} today={today} onClose={() => setOpen(false)} />}
    </>
  );
}
