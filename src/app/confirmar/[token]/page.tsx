import Link from "next/link";
import { logOut } from "@/app/actions";
import { ConfirmForm } from "@/components/mail-forms";
import { Welcome } from "@/components/welcome";
import { findToken } from "@/server/accounts";
import { getDb } from "@/server/db";
import { currentUser } from "@/server/session";

export const metadata = { title: "Confirma tu correo", robots: { index: false } };

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ next?: string | string[] }> };

export default async function Page({ params, searchParams }: Props) {
  const { token } = await params;
  const { next } = await searchParams;
  const found = await findToken(await getDb(), token, "verify");
  if (!found) {
    return (
      <Welcome title="Este enlace ya no sirve" text="Puede que ya hayas confirmado tu correo. Entra, y si hace falta te enviamos otro.">
        <Link className="button" href="/">Entrar</Link>
      </Welcome>
    );
  }
  const after = typeof next === "string" ? next : "/";
  const user = await currentUser();
  if (!user) {
    const here = `/confirmar/${token}` + (after === "/" ? "" : `?next=${encodeURIComponent(after)}`);
    return (
      <Welcome title="Entra para confirmar tu correo" text={`Usa ${found.email} y la contraseña que elegiste. Si no creaste este usuario, cierra esta página.`}>
        <Link className="button" href={{ pathname: "/entrar", query: { next: here } }}>Entrar</Link>
      </Welcome>
    );
  }
  if (user.id !== found.userId) {
    return (
      <Welcome title="Estás usando otro usuario" text={`Cierra la sesión de ${user.email} y vuelve a abrir el enlace para confirmar ${found.email}.`}>
        <form action={logOut}><button className="button">Cerrar sesión</button></form>
      </Welcome>
    );
  }
  return (
    <Welcome title="Confirma tu correo" text={found.email}>
      <ConfirmForm token={token} next={after} />
    </Welcome>
  );
}
