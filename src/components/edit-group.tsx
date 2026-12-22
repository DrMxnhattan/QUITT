"use client";

import { useState } from "react";
import { deleteGroup, renameGroup } from "@/app/actions";
import { NameSheet } from "./name-sheet";

export function EditGroup({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="link" onClick={() => setOpen(true)}>Editar grupo</button>
      {open && (
        <NameSheet title="Editar grupo" initial={name} onSave={(value) => renameGroup(id, value)} onClose={() => setOpen(false)}
          extras={[{ label: "Eliminar grupo", confirm: "Las cuentas quedarán sueltas. Toca otra vez", run: () => deleteGroup(id) }]} />
      )}
    </>
  );
}
