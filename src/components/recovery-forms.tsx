"use client";

import Link from "next/link";
import { useActionState } from "react";
import { recover, saveSecret, type RecoverState, type SecretState } from "@/app/actions";
import { MIN_WORD } from "@/lib/secret-word";

/** `next` is where to go afterwards, for whoever is still arriving. */
export function SecretForm({ hint, askPassword, email, next }: { hint: string | null; askPassword: boolean; email: string; next: string }) {
  const [state, action, pending] = useActionState(saveSecret, {} as SecretState);
  return (
    <form action={action}>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="word">Palabra secreta</label>
        <input className="input" id="word" name="word" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={60} required
          aria-describedby="word-help" defaultValue={state.word} />
        <p className="secondary" id="word-help">Mínimo {MIN_WORD} letras o números. Elige algo que otras personas no puedan adivinar, ni con la pista.</p>
      </div>
      <div className="field">
        <label htmlFor="hint">Pista</label>
        <input className="input" id="hint" name="hint" autoComplete="off" maxLength={100} required aria-describedby="hint-help" defaultValue={state.hint ?? hint ?? ""} />
        <p className="secondary" id="hint-help">La verá cualquiera que escriba tu correo para recuperar la contraseña.</p>
      </div>
      {askPassword && (
        <div className="field">
          <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
          <label htmlFor="password">Tu contraseña</label>
          <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
      )}
      <button className="button" disabled={pending}>Guardar</button>
      <Link className="link" href={next}>Ahora no</Link>
    </form>
  );
}

/** First the email, and then its hint with the rest. */
export function RecoverForm() {
  const [state, action, pending] = useActionState(recover, {} as RecoverState);
  if (!state.hint) {
    return (
      <form action={action} key="email">
        {state.error && <p className="error" role="alert">{state.error}</p>}
        <div className="field">
          <label htmlFor="email">Correo</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} />
        </div>
        <button className="button" disabled={pending}>Ver mi pista</button>
      </form>
    );
  }
  return (
    <form action={action} key="word">
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <input type="hidden" name="email" autoComplete="username" value={state.email} readOnly />
      <div className="card padded">
        <p className="secondary">Tu pista</p>
        <p className="strong">{state.hint}</p>
      </div>
      <div className="field">
        <label htmlFor="word">Palabra secreta</label>
        <input className="input" id="word" name="word" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={60} required autoFocus defaultValue={state.word} />
      </div>
      <div className="field">
        <label htmlFor="password">Contraseña nueva</label>
        <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <p className="secondary">Mínimo 8 caracteres. Se cerrará la sesión en tus demás dispositivos.</p>
      </div>
      <button className="button" disabled={pending}>Guardar y entrar</button>
    </form>
  );
}
