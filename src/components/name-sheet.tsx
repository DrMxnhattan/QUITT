"use client";

import { useState, type ComponentProps } from "react";
import type { Result } from "@/app/actions";
import { Sheet } from "./sheet";

type Props = Pick<ComponentProps<typeof Sheet>, "title" | "extras" | "onClose"> & {
  initial?: string;
  hint?: string;
  onSave: (name: string) => Promise<Result>;
};

export function NameSheet({ initial = "", hint, onSave, ...sheet }: Props) {
  const [name, setName] = useState(initial);
  return (
    <Sheet {...sheet} onSubmit={() => onSave(name)}>
      <div className="field">
        <label htmlFor="name-field">Nombre</label>
        <input className="input" id="name-field" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        {hint && <p className="secondary">{hint}</p>}
      </div>
    </Sheet>
  );
}
