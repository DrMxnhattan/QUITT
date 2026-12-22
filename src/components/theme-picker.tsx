"use client";

import { useTransition } from "react";
import { setTheme } from "@/app/actions";
import { THEMES, type Theme } from "@/lib/theme";

const LABELS: Record<Theme, string> = { auto: "Automática", light: "Clara", dark: "Oscura" };

export function ThemePicker({ theme }: { theme: Theme }) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="segments" role="group" aria-label="Apariencia">
      {THEMES.map((value) => (
        <button key={value} aria-pressed={theme === value} disabled={pending} onClick={() => startTransition(() => setTheme(value))}>{LABELS[value]}</button>
      ))}
    </div>
  );
}
