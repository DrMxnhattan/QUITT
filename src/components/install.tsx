"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { device, install, isInstalled, onOffer, type Device } from "@/lib/install";

type State = "unknown" | "installed" | "offered" | "by-hand";

const read = (): State => (isInstalled() ? "installed" : window.installOffer ? "offered" : "by-hand");
const useInstall = () => useSyncExternalStore<State>(onOffer, read, () => "unknown");
const never = () => () => {};

const GUIDES: { device: Device; title: string; steps: string[] }[] = [
  {
    device: "iphone", title: "iPhone o iPad",
    steps: [
      "Abre esta página en Safari.",
      "Toca el botón Compartir. Si no lo ves, está dentro del botón de menú, junto a la dirección.",
      "Baja por la lista y toca «Agregar a inicio».",
      "Deja activado «Abrir como app web», si aparece, y toca Agregar.",
    ],
  },
  {
    device: "android", title: "Android",
    steps: ["Abre esta página en Chrome.", "Toca los tres puntos, a la derecha de la dirección.", "Toca «Instalar y crear acceso directo» y luego «Instalar»."],
  },
  {
    device: "computer", title: "Computador",
    steps: [
      "Abre esta página en Chrome.",
      "Haz clic en el ícono de instalar, al final de la barra de direcciones.",
      "Si no lo ves, abre los tres puntos, elige «Transmitir, guardar y compartir» y luego «Instalar página como app».",
    ],
  },
];

export function InstallGuide() {
  const state = useInstall();
  const mine = useSyncExternalStore<Device | null>(never, device, () => null);
  if (state === "installed") return <p className="pill done" role="status">Ya estás usando la app instalada.</p>;
  return (
    <>
      {state === "offered" && <button className="button" onClick={install}>Instalar QUITT</button>}
      <div className="card">
        {GUIDES.map((guide) => (
          // The key makes it open once the device is known.
          <details key={`${guide.device}-${guide.device === mine}`} className="guide" open={guide.device === mine && state !== "offered"}>
            <summary>{guide.title}</summary>
            <ol>{guide.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          </details>
        ))}
      </div>
    </>
  );
}

const DISMISSED = "instalar-no";
function wasDismissed(): boolean {
  // Some browsers refuse to keep anything.
  try { return localStorage.getItem(DISMISSED) !== null; } catch { return false; }
}

/** An offer on the main page, until the person installs it or says no. */
export function InstallCard() {
  const state = useInstall();
  const dismissedBefore = useSyncExternalStore(never, wasDismissed, () => true);
  const [dismissed, setDismissed] = useState(false);
  if (state === "unknown" || state === "installed" || dismissedBefore || dismissed) return null;
  const dismiss = () => {
    try { localStorage.setItem(DISMISSED, "1"); } catch { /* It will ask again next time. */ }
    setDismissed(true);
  };
  return (
    <section className="card padded section">
      <h2>Instala QUITT</h2>
      <p className="secondary">Ábrela desde tu pantalla de inicio o tu escritorio, como cualquier app.</p>
      <div className="actions">
        {state === "offered" ? <button className="button quiet" onClick={install}>Instalar</button> : <Link className="button quiet" href="/instalar">Ver cómo</Link>}
        <button className="link" onClick={dismiss}>Ahora no</button>
      </div>
    </section>
  );
}
