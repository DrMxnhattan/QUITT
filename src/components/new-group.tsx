"use client";

import { useState } from "react";
import { createGroup } from "@/app/actions";
import { NameSheet } from "./name-sheet";

export function NewGroup() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="button quiet" onClick={() => setOpen(true)}>Nuevo grupo</button>
      {open && (
        <NameSheet title="Nuevo grupo" onSave={createGroup} onClose={() => setOpen(false)}
          hint="Reúne varios quitts, por ejemplo los de un viaje, para resolverlos juntos. Después podrás invitar a los demás." />
      )}
    </>
  );
}
