"use client";

import { useState } from "react";
import { addGroupPerson, removeGroupPerson, replaceExpiredGroupInvite } from "@/app/actions";
import { PersonBalance } from "./balance";
import { InviteButton } from "./invite-button";
import { NameSheet } from "./name-sheet";
import { Sheet } from "./sheet";

export type GroupPersonRow = { key: string; name: string; isMe: boolean; hasUser: boolean; canRemove: boolean; balance: number };

type Props = { groupId: string; groupName: string; people: GroupPersonRow[]; code: string | null; expires: string };

export function GroupPeople({ groupId, groupName, people, code, expires }: Props) {
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState<GroupPersonRow | null>(null);
  return (
    <section className="section">
      <h2>Participantes</h2>
      <ul className="card list">
        {people.map((person) => (
          <li key={person.key} className="row">
            <span className={`avatar${person.hasUser ? " linked" : ""}`} aria-hidden="true">{[...person.name][0]?.toUpperCase()}</span>
            <span className="grow">
              <span>{person.isMe ? "Tú" : person.name}</span>
              {!person.isMe && <span className="secondary">{person.hasUser ? "Con usuario" : "Sin usuario todavía"}</span>}
            </span>
            {person.canRemove && <button className="link" aria-label={`Quitar a ${person.name} del grupo`} onClick={() => setLeaving(person)}>Quitar</button>}
            <PersonBalance amount={person.balance} />
          </li>
        ))}
      </ul>
      <InviteButton name={groupName} code={code} expires={expires} onCreate={() => replaceExpiredGroupInvite(groupId)} />
      <button className="button quiet" onClick={() => setAdding(true)}>Agregar persona</button>
      {adding && (
        <NameSheet title="Agregar persona" onSave={(name) => addGroupPerson(groupId, name)} onClose={() => setAdding(false)}
          hint="Saldrá ya puesta en los quitts que crees en este grupo. Los que ya existen no cambian." />
      )}
      {leaving && (
        <Sheet title="Quitar del grupo" submitLabel="Quitar" onSubmit={() => removeGroupPerson(groupId, leaving.key)} onClose={() => setLeaving(null)}>
          <p>{leaving.name} no saldrá en los quitts nuevos{leaving.hasUser ? " y dejará de ver el grupo" : ""}.</p>
        </Sheet>
      )}
    </section>
  );
}
