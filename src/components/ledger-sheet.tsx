"use client";

import { useState } from "react";
import { deleteLedger, renewInvite, updateLedger } from "@/app/actions";
import type { Ledger } from "@/server/ledgers";
import { GroupPicker } from "./group-picker";
import { Sheet } from "./sheet";

type Props = { ledger: Ledger; groups: { id: string; name: string }[]; onClose: () => void };

export function LedgerSheet({ ledger, groups, onClose }: Props) {
  const [name, setName] = useState(ledger.name);
  const [groupId, setGroupId] = useState(ledger.groupId);
  return (
    <Sheet title="Editar cuenta" onClose={onClose} onSubmit={() => updateLedger(ledger.id, name, groupId)}
      extras={[
        { label: "Cambiar el enlace de invitación", confirm: "El enlace anterior dejará de servir. Toca otra vez", run: () => renewInvite(ledger.id) },
        { label: "Eliminar cuenta", confirm: "Se borrarán todos sus gastos. Toca otra vez", run: () => deleteLedger(ledger.id) },
      ]}>
      <div className="field">
        <label htmlFor="edit-ledger-name">Nombre</label>
        <input className="input" id="edit-ledger-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
      </div>
      <GroupPicker groups={groups} value={groupId} onChange={setGroupId} />
    </Sheet>
  );
}
