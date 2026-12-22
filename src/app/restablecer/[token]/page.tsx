import Link from "next/link";
import { ResetForm } from "@/components/mail-forms";
import { Welcome } from "@/components/welcome";
import { findToken } from "@/server/accounts";
import { getDb } from "@/server/db";

export const metadata = { title: "Contraseña nueva", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await findToken(await getDb(), token, "reset");
  if (!found) {
    return (
      <Welcome title="Este enlace ya no sirve" text="Los enlaces para cambiar la contraseña sirven una sola vez, durante una hora.">
        <Link className="button" href="/olvide">Pedir otro</Link>
      </Welcome>
    );
  }
  return (
    <Welcome title="Elige una contraseña nueva" text={`Para ${found.email}. Se cerrará la sesión en los demás dispositivos.`}>
      <ResetForm token={token} email={found.email} />
    </Welcome>
  );
}
