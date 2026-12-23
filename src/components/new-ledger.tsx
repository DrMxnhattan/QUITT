"use client";

import { useState } from "react";
import { createLedger } from "@/app/actions";
import { GroupPicker } from "./group-picker";
import { Sheet } from "./sheet";

export type GroupChoice = { id: string; name: string; people: { key: string; name: string; isMe: boolean }[] };

type Props = { groups: GroupChoice[]; groupId?: string; label?: string };

export function NewLedger({ groups, groupId: initialGroup, label = "Nuevo quitt" }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [people, setPeople] = useState("");
  const [groupId, setGroupId] = useState<string | null>(null);
  /** People of the group who don't take part in this one. */
  const [left, setLeft] = useState<string[]>([]);
  const pickGroup = (id: string | null) => { setGroupId(id); setLeft([]); };
  const start = () => { pickGroup(initialGroup ?? null); setName(""); setPeople(""); setOpen(true); };

  const inGroup = groups.find((g) => g.id === groupId)?.people.filter((p) => !p.isMe) ?? [];
  const chosen = inGroup.filter((p) => !left.includes(p.key)).map((p) => p.key);
  const toggle = (key: string) => setLeft(left.includes(key) ? left.filter((k) => k !== key) : [...left, key]);

  return (
    <>
      <button className="button" onClick={start}>{label}</button>
      {open && (
        <Sheet title="Nuevo quitt" submitLabel="Crear" onClose={() => setOpen(false)}
          onSubmit={() => createLedger(name, people.split(/[,\n]/).map((p) => p.trim()).filter(Boolean), groupId, chosen)}>
          <div className="field">
            <label htmlFor="ledger-name">Nombre del quitt</label>
            <input className="input" id="ledger-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required placeholder="Por ejemplo, Comidas" />
          </div>
          <GroupPicker groups={groups} value={groupId} onChange={pickGroup} />
          {inGroup.length > 0 && (
            <fieldset className="field">
              <legend>¿Quiénes participan?</legend>
              <ul className="card list">
                <li><label className="row"><input className="check" type="checkbox" checked disabled /><span className="grow">Tú</span></label></li>
                {inGroup.map((person) => (
                  <li key={person.key}>
                    <label className="row">
                      <input className="check" type="checkbox" checked={!left.includes(person.key)} onChange={() => toggle(person.key)} />
                      <span className="grow">{person.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="secondary">Si quitas a alguien aquí, sigue en el grupo.</p>
            </fieldset>
          )}
          <div className="field">
            <label htmlFor="ledger-people">{inGroup.length > 0 ? "¿Alguien más? Separa los nombres con comas" : "Las demás personas, separadas por comas"}</label>
            <input className="input" id="ledger-people" value={people} onChange={(e) => setPeople(e.target.value)} placeholder={inGroup.length > 0 ? "" : "Laura, Andrés, Camila"} />
            <p className="secondary">{groupId ? "También quedarán en el grupo." : "Tú ya estás en la lista."} Puedes agregar más personas después.</p>
          </div>
        </Sheet>
      )}
    </>
  );
}
