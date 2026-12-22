import { redirect } from "next/navigation";
import { logOut } from "@/app/actions";
import { ResendForm } from "@/components/mail-forms";
import { Welcome } from "@/components/welcome";
import { mustVerify } from "@/server/accounts";
import { currentUser } from "@/server/session";

export const metadata = { title: "Confirma tu correo" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const user = (await currentUser()) ?? redirect("/entrar");
  if (!mustVerify(user)) redirect("/");
  return (
    <Welcome title="Confirma tu correo"
      text={<>Abre el enlace que enviamos a {user.email}. Si no lo ves en unos minutos, busca en el correo no deseado o pide otro.</>}>
      <ResendForm next={typeof next === "string" ? next : "/"} />
      <form action={logOut}><button className="link">Usar otro correo</button></form>
    </Welcome>
  );
}
