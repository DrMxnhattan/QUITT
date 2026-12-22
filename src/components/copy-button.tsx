"use client";

import { useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Without permission to copy, the text beside the button can still be selected.
    }
  };
  return <button className="link" aria-label={copied ? "Copiado" : label} onClick={copy}>{copied ? "Copiado" : "Copiar"}</button>;
}
