import { cookies } from "next/headers";
import { logOut } from "@/app/actions";
import { ThemePicker } from "@/components/theme-picker";
import { readTheme } from "@/lib/theme";
import { requireUser } from "@/server/session";

export const metadata = { title: "Mi cuenta" };

export default async function ProfilePage() {
  const user = await requireUser();
  return (
    <div className="stack narrow">
      <h1>Mi cuenta</h1>
      <section className="card">
        <div className="row">
          <span className="avatar linked" aria-hidden="true">{[...user.name][0]?.toUpperCase()}</span>
          <span className="grow"><span className="strong">{user.name}</span><span className="secondary">{user.email}</span></span>
        </div>
      </section>
      <section className="section"><h2>Apariencia</h2><ThemePicker theme={readTheme((await cookies()).get("tema")?.value)} /></section>
      <form action={logOut}><button className="button danger">Cerrar sesión</button></form>
    </div>
  );
}
