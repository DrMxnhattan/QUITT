"use client";

import { useState, useTransition } from "react";
import { acceptInvite } from "@/app/actions";
import { findOwnName } from "@/lib/person";

type Props = { code: string; members: { id: string; name: string; taken: boolean }[]; suggestion: string };

export function JoinForm({ code, members, suggestion }: Props) {
  const same = findOwnName(members.filter((m) => !m.taken), suggestion);
  const [memberId, setMemberId] = useState<string | null>(same?.id ?? null);
  const [alias, setAlias] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const chosen = members.find((m) => m.id === memberId)?.name ?? alias.trim();
  const join = () => startTransition(async () => {
    const result = await acceptInvite(code, memberId ? { memberId } : { name: alias });
    setError(result?.error);
  });

  return (
    <form onSubmit={(event) => { event.preventDefault(); if (chosen && !pending) join(); }}>
      <fieldset className="field">
        <legend>¿Estás en la lista? Elige tu nombre</legend>
        <ul className="card list">
          {members.map((m) => (
            <li key={m.id}>
              <label className="row">
                <input className="check" type="radio" name="member" disabled={m.taken} checked={memberId === m.id}
                  onChange={() => { setMemberId(m.id); setAlias(""); }} />
                <span className="grow">{m.name}</span>
                {m.taken && <span className="secondary">Ya asociado</span>}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="field">
        <label htmlFor="alias">¿No estás? Agrégate con tu nombre o un seudónimo</label>
        <input className="input" id="alias" value={alias} maxLength={60} placeholder={suggestion}
          onChange={(e) => { setAlias(e.target.value); setMemberId(null); }} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" disabled={!chosen || pending}>{chosen ? `Entrar como ${chosen}` : "Elige tu nombre o agrégate"}</button>
    </form>
  );
}
