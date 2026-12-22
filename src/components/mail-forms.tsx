"use client";

import { useActionState } from "react";
import { confirmEmail, requestReset, resendVerification, resetPassword, type MailState, type Result } from "@/app/actions";

function Messages({ error, done }: MailState) {
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {done && <p className="pill done" role="status">{done}</p>}
    </>
  );
}

export function ResendForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(resendVerification, {});
  return (
    <form action={action}>
      <Messages {...state} />
      <input type="hidden" name="next" value={next} />
      <button className="button" disabled={pending}>Enviar otra vez</button>
    </form>
  );
}

export function ConfirmForm({ token, next }: { token: string; next: string }) {
  const [state, action, pending] = useActionState(confirmEmail.bind(null, token), {} as Result);
  return (
    <form action={action}>
      <Messages {...state} />
      <input type="hidden" name="next" value={next} />
      <button className="button" disabled={pending}>Confirmar mi correo</button>
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestReset, {});
  return (
    <form action={action}>
      <Messages {...state} />
      <div className="field">
        <label htmlFor="email">Correo</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <button className="button" disabled={pending}>Enviar enlace</button>
    </form>
  );
}

export function ResetForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState(resetPassword.bind(null, token), {} as Result);
  return (
    <form action={action}>
      <Messages {...state} />
      <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
      <div className="field">
        <label htmlFor="password">Contraseña nueva</label>
        <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <p className="secondary">Mínimo 8 caracteres.</p>
      </div>
      <button className="button" disabled={pending}>Guardar y entrar</button>
    </form>
  );
}
