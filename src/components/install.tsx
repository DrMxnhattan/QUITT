"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { install, isInstalled, onOffer } from "@/lib/install";
import { canPrompt, inChrome, inSafari, placeOf, type Place } from "@/lib/install-place";
import { CopyButton } from "./copy-button";

type State = "unknown" | "open" | "installed" | "offered" | "by-hand";

const read = (): State => (isInstalled() ? "open" : window.installOffer ? "offered" : window.installedHere ? "installed" : "by-hand");
const useInstall = () => useSyncExternalStore<State>(onOffer, read, () => "unknown");
const never = () => () => {};

const MENU = "Toca los tres puntos";

/** The steps by hand, with the names that each browser gives them. */
const STEPS: Record<Place, string[]> = {
  "iphone-safari": [
    "Toca el botón Compartir, el cuadrado con una flecha hacia arriba. Si no lo ves, toca primero los tres puntos.",
    "Baja por la lista y toca «Agregar a inicio». Si no está, toca «Editar acciones» al final y agrégala.",
    "Deja activado «Abrir como app web», si aparece, y toca «Agregar».",
  ],
  "iphone-chrome": [
    "Toca el botón Compartir, a la derecha de la dirección.",
    "Baja por la lista y toca «Agregar a la pantalla principal» o «Agregar a inicio».",
    "Toca «Agregar».",
  ],
  "iphone-other": [
    "Busca el botón Compartir, junto a la dirección o en el menú.",
    "Baja por la lista y toca «Agregar a inicio». Si no aparece, abre este enlace en Safari.",
    "Toca «Agregar».",
  ],
  "iphone-app": [
    `${MENU} o el botón Compartir de esta pantalla.`,
    "Elige «Abrir en Safari» o «Abrir en el navegador».",
    "Si no aparece, copia el enlace de abajo y pégalo en Safari.",
  ],
  "android-prompt": [`${MENU}, a la derecha de la dirección.`, "Toca «Instalar app» o «Agregar a pantalla principal».", "Toca «Instalar»."],
  "android-samsung": ["Toca el menú de tres líneas, abajo a la derecha.", "Toca «Agregar página a» y luego «Pantalla de inicio».", "Toca «Agregar»."],
  "android-firefox": [`${MENU}, junto a la dirección.`, "Toca «Instalar» o «Agregar a la pantalla de inicio».", "Confirma con «Agregar»."],
  "android-app": [`${MENU} de esta pantalla.`, "Elige «Abrir en Chrome» o «Abrir en el navegador».", "Si no aparece, copia el enlace de abajo y pégalo en Chrome."],
  "computer-prompt": ["Haz clic en el ícono de instalar, al final de la barra de direcciones.", "Si no lo ves, abre los tres puntos, elige «Transmitir, guardar y compartir» y luego «Instalar página como app»."],
  "computer-edge": ["Haz clic en el ícono de instalar, al final de la barra de direcciones.", "Si no lo ves, abre los tres puntos, elige «Más herramientas», luego «Aplicaciones» y «Instalar este sitio como una aplicación»."],
  "mac-safari": ["En la barra de menús, abre «Archivo».", "Elige «Agregar al Dock» y haz clic en «Agregar».", "Si no aparece, tu Mac necesita macOS Sonoma o más nuevo. También puedes abrir este enlace en Chrome."],
  "windows-firefox": ["Haz clic en el botón de apps web, al final de la barra de direcciones.", "Confirma, y QUITT queda en la barra de tareas y en el menú Inicio.", "Si no ves el botón, actualiza Firefox o abre este enlace en Chrome o Edge."],
  "computer-other": ["Este navegador no puede instalar apps web.", "Copia el enlace de abajo y ábrelo en Chrome o Edge."],
};

/** What to call the steps, when they are not the only thing to see. */
function titleOf(place: Place): string {
  if (place.endsWith("-app")) return "Ábrela primero en tu navegador";
  return place.startsWith("iphone") ? "En tu iPhone o iPad" : place.startsWith("android") ? "En tu Android" : "En tu computador";
}

const placeNow = () => placeOf(navigator.userAgent, navigator.maxTouchPoints);
const linkNow = () => `${location.origin}/instalar`;

/** `userAgent` is what the browser told the server, so that the page already comes right. */
export function InstallGuide({ userAgent }: { userAgent: string }) {
  const state = useInstall();
  const place = useSyncExternalStore<Place>(never, placeNow, () => placeOf(userAgent));
  const link = useSyncExternalStore(never, linkNow, () => "");
  const [answer, setAnswer] = useState<"accepted" | "dismissed" | "none">();
  const [pending, startTransition] = useTransition();
  const start = () => startTransition(async () => setAnswer(await install()));

  if (state === "open") return <p className="pill done" role="status">Ya estás usando la app instalada.</p>;
  if (state === "installed") {
    return (
      <section className="section" role="status">
        <p className="pill done">QUITT ya está instalada en este dispositivo.</p>
        <p className="secondary">Búscala por su ícono {place.startsWith("computer") ? "en tus aplicaciones o en el escritorio" : "en tu pantalla de inicio o entre tus apps"}. Puede tardar unos segundos en aparecer.</p>
      </section>
    );
  }

  const byPrompt = state === "offered" || (canPrompt(place) && answer !== "none");
  return (
    <>
      {byPrompt && answer === "dismissed" && state !== "offered" && (
        <section className="section">
          <p className="secondary" role="status">No se instaló. Puedes intentarlo otra vez cuando quieras.</p>
          {/* The browser makes a new offer only when the page loads again. */}
          <button className="button" onClick={() => location.reload()}>Volver a intentar</button>
        </section>
      )}
      {byPrompt && (answer !== "dismissed" || state === "offered") && (
        <section className="section">
          <button className="button" disabled={pending || answer === "accepted"} onClick={start}>
            {answer === "accepted" ? "Instalando…" : pending ? "Abriendo…" : "Instalar QUITT"}
          </button>
          <p className="secondary">Tu navegador te pedirá que lo confirmes.</p>
        </section>
      )}
      {!byPrompt && (
        <section className="section">
          {link && place === "iphone-app" && <a className="button" href={inSafari(link)}>Abrir en Safari</a>}
          {link && (place === "android-app" || place === "android-firefox") && <a className="button" href={inChrome(link)}>Abrir en Chrome</a>}
          {place.endsWith("-app") && <p className="secondary">Desde aquí, dentro de otra app, no se puede instalar. Si el botón no hace nada, sigue estos pasos:</p>}
          <h2>{titleOf(place)}</h2>
          <ol className="card steps">{STEPS[place].map((step) => <li key={step}>{step}</li>)}</ol>
        </section>
      )}
      {link && (
        <div className="field">
          <label htmlFor="install-link">{byPrompt ? "Para instalarla en otro dispositivo, abre allí este enlace" : "Enlace para instalar"}</label>
          <div className="share-row card">
            <input className="input" id="install-link" readOnly value={link} onFocus={(e) => e.target.select()} />
            <CopyButton text={link} label="Copiar enlace" />
          </div>
        </div>
      )}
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
  if (state === "unknown" || state === "open" || state === "installed" || dismissedBefore || dismissed) return null;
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
