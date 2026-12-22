import { SecretForm } from "@/components/recovery-forms";
import { Welcome } from "@/components/welcome";
import { safeNext } from "@/lib/next-path";
import { justSignedIn, requireUser } from "@/server/session";

export const metadata = { title: "Palabra secreta" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const user = await requireUser();
  return (
    <Welcome title={user.secretHint === null ? "Elige tu palabra secreta" : "Cambia tu palabra secreta"}
      text="Si olvidas tu contraseña, es la única forma de elegir otra y volver a entrar. Te mostraremos la pista para que la recuerdes.">
      <SecretForm hint={user.secretHint} askPassword={!(await justSignedIn())} email={user.email} next={safeNext(next)} />
    </Welcome>
  );
}
