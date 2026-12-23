"use client";

import { useState, type ComponentProps } from "react";
import type { Result } from "@/app/actions";
import { Sheet } from "./sheet";

type Props = Pick<ComponentProps<typeof Sheet>, "title" | "extras" | "onClose"> & {
  initial?: string;
  hint?: string;
  /** Names to pick with a tap, from the group. */
  suggestions?: string[];
  onSave: (name: string) => Promise<Result>;
};

export function NameSheet({ initial = "", hint, suggestions = [], onSave, ...sheet }: Props) {
  const [name, setName] = useState(initial);
  return (
    <Sheet {...sheet} onSubmit={() => onSave(name)}>
      <div className="field">
        <label htmlFor="name-field">Nombre</label>
        <input className="input" id="name-field" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        {hint && <p className="secondary">{hint}</p>}
      </div>
      {suggestions.length > 0 && (
        <fieldset className="field">
          <legend>Del grupo</legend>
          <div className="chips">
            {suggestions.map((option) => (
              <label key={option} className="chip"><input type="radio" name="suggestion" checked={name === option} onChange={() => setName(option)} />{option}</label>
            ))}
          </div>
        </fieldset>
      )}
    </Sheet>
  );
}
