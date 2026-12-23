"use client";

import { useState } from "react";
import type { Result } from "@/app/actions";
import { ActionButton } from "./action-button";

type Props = {
  /** Of the ledger or group. */
  name: string;
  code: string | null;
  expires: string;
  /** Makes a new link once the old one expired. */
  onCreate: () => Promise<Result>;
};

export function InviteButton({ name, code, expires, onCreate }: Props) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const [link, setLink] = useState("");
  const share = async () => {
    const url = `${location.origin}/unirse/${code}`;
    setLink(url);
    // Phones offer their own list of apps. On computers, copying is quicker.
    if (matchMedia("(pointer: coarse)").matches && navigator.share) {
      try {
        await navigator.share({ title: `Únete a ${name}`, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("manual");
    }
  };
  if (!code) {
    return <ActionButton className="button" action={onCreate}>Crear enlace de invitación</ActionButton>;
  }
  return (
    <>
      <button className="button" onClick={share}>{state === "copied" ? "Enlace copiado" : "Invitar con un enlace"}</button>
      {state === "manual" && (
        <div className="field">
          <label htmlFor="invite-link">Copia este enlace</label>
          <input className="input" id="invite-link" readOnly value={link} onFocus={(e) => e.target.select()} />
        </div>
      )}
      <p className="secondary">El enlace sirve hasta el {expires}. Compártelo solo con quienes participan.</p>
    </>
  );
}
