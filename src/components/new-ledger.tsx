"use client";

import { useState } from "react";
import { createLedger } from "@/app/actions";
import { GroupPicker } from "./group-picker";
import { Sheet } from "./sheet";

type Props = { groups: { id: string; name: string }[]; groupId?: string; label?: string };

export function NewLedger({ groups, groupId: initialGroup, label = "Nueva cuenta" }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [people, setPeople] = useState("");
  const [groupId, setGroupId] = useState<string | null>(null);
  const start = () => { setGroupId(initialGroup ?? null); setName(""); setPeople(""); setOpen(true); };
  return (
    <>
      <button className="button" onClick={start}>{label}</button>
      {open && (
        <Sheet title="Nueva cuenta" submitLabel="Crear" onClose={() => setOpen(false)}
          onSubmit={() => createLedger(name, people.split(/[,\n]/).map((p) => p.trim()).filter(Boolean), groupId)}>
          <div className="field">
            <label htmlFor="ledger-name">Nombre de la cuenta</label>
            <input className="input" id="ledger-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required placeholder="Por ejemplo, Comidas" />
          </div>
          <div className="field">
            <label htmlFor="ledger-people">Las demás personas, separadas por comas</label>
            <input className="input" id="ledger-people" value={people} onChange={(e) => setPeople(e.target.value)} placeholder="Laura, Andrés, Camila" />
            <p className="secondary">Tú ya estás en la lista. Puedes agregar más personas después.</p>
          </div>
          <GroupPicker groups={groups} value={groupId} onChange={setGroupId} />
        </Sheet>
      )}
    </>
  );
}
