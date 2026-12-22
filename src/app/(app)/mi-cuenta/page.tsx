import { cookies } from "next/headers";
import { logOut } from "@/app/actions";
import { PaymentMethods } from "@/components/payment-methods";
import { ThemePicker } from "@/components/theme-picker";
import { readTheme } from "@/lib/theme";
import { getDb } from "@/server/db";
import { methodsOf } from "@/server/payment-methods";
import { requireUser } from "@/server/session";

export const metadata = { title: "Mi cuenta" };

export default async function ProfilePage() {
  const user = await requireUser();
  const methods = (await methodsOf(await getDb(), [user.id])).get(user.id)!;
  return (
    <div className="stack narrow">
      <h1>Mi cuenta</h1>
      <section className="card">
        <div className="row">
          <span className="avatar linked" aria-hidden="true">{[...user.name][0]?.toUpperCase()}</span>
          <span className="grow"><span className="strong">{user.name}</span><span className="secondary">{user.email}</span></span>
        </div>
      </section>
      <section className="section">
        <h2>Cómo me pueden pagar</h2>
        <PaymentMethods methods={methods} />
        <p className="secondary">Solo las ve quien te debe en una cuenta o grupo, cuando va a pagarte.</p>
      </section>
      <section className="section"><h2>Apariencia</h2><ThemePicker theme={readTheme((await cookies()).get("tema")?.value)} /></section>
      <form action={logOut}><button className="button danger">Cerrar sesión</button></form>
    </div>
  );
}
