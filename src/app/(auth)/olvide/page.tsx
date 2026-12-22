import Link from "next/link";
import { ForgotForm } from "@/components/mail-forms";
import { RecoverForm } from "@/components/recovery-forms";
import { Welcome } from "@/components/welcome";
import { canSendMail } from "@/server/mail";

export const metadata = { title: "Olvidé mi contraseña" };

export default function Page() {
  const byMail = canSendMail();
  return (
    <Welcome title="Recupera tu contraseña" text={byMail
      ? "Escribe tu correo y te enviamos un enlace para elegir una nueva."
      : "Con tu palabra secreta puedes elegir otra. Escribe tu correo y te mostramos la pista."}>
      {byMail ? <ForgotForm /> : <RecoverForm />}
      <p><Link className="link" href="/entrar">Volver a entrar</Link></p>
    </Welcome>
  );
}
