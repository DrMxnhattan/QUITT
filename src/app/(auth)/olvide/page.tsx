import Link from "next/link";
import { ForgotForm } from "@/components/mail-forms";
import { Welcome } from "@/components/welcome";

export const metadata = { title: "Olvidé mi contraseña" };

export default function Page() {
  return (
    <Welcome title="Recupera tu contraseña" text="Escribe tu correo y te enviamos un enlace para elegir una nueva.">
      <ForgotForm />
      <p><Link className="link" href="/entrar">Volver a entrar</Link></p>
    </Welcome>
  );
}
