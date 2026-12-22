"use client";

import Link from "next/link";
import { useActionState } from "react";
import { logIn, register } from "@/app/actions";

export function AuthForm({ mode, next, canReset }: { mode: "entrar" | "registro"; next?: string; canReset?: boolean }) {
  const isNew = mode === "registro";
  const [state, action, pending] = useActionState(isNew ? register : logIn, {});
  return (
    <main className="welcome">
      <div className="stack">
        <div>
          <p className="secondary">QUITT</p>
          <h1>{isNew ? "Crea tu usuario" : "Entra a tus cuentas"}</h1>
        </div>
        <form action={action}>
          {next && <input type="hidden" name="next" value={next} />}
          {state.error && <p className="error" role="alert">{state.error}</p>}
          {isNew && (
            <div className="field">
              <label htmlFor="name">Nombre</label>
              <input className="input" id="name" name="name" autoComplete="name" maxLength={60} required defaultValue={state.name} />
            </div>
          )}
          <div className="field">
            <label htmlFor="email">Correo</label>
            <input className="input" id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} />
          </div>
          <div className="field">
            <label htmlFor="password">Contraseña</label>
            <input className="input" id="password" name="password" type="password" required
              autoComplete={isNew ? "new-password" : "current-password"} minLength={isNew ? 8 : undefined} />
            {isNew && <p className="secondary">Mínimo 8 caracteres.</p>}
          </div>
          <button className="button" disabled={pending}>{isNew ? "Crear usuario" : "Entrar"}</button>
        </form>
        {canReset && <p><Link className="link" href="/olvide">Olvidé mi contraseña</Link></p>}
        <p>
          {isNew ? "¿Ya tienes usuario? " : "¿Primera vez aquí? "}
          <Link className="link" href={{ pathname: isNew ? "/entrar" : "/registro", query: next ? { next } : {} }}>{isNew ? "Entra" : "Crea tu usuario"}</Link>
        </p>
      </div>
    </main>
  );
}
