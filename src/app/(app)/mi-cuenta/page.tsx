import { cookies } from "next/headers";
import Link from "next/link";
import { logOut } from "@/app/actions";
import { PaymentMethods } from "@/components/payment-methods";
import { ThemePicker } from "@/components/theme-picker";
import { countryName } from "@/lib/countries";
import { formatDate, today } from "@/lib/dates";
import { ageOn } from "@/lib/person";
import { readTheme } from "@/lib/theme";
import { getDb } from "@/server/db";
import { canSendMail } from "@/server/mail";
import { methodsOf } from "@/server/payment-methods";
import { personOf } from "@/server/person";
import { requireUser } from "@/server/session";

export const metadata = { title: "Mi cuenta" };

export default async function ProfilePage() {
  const user = await requireUser();
  const methods = (await methodsOf(await getDb(), [user.id])).get(user.id)!;
  const person = await personOf(await getDb(), user);
  const age = person && ageOn(today(), person.birthDate);
  const facts = person && [
    ["Nombres", person.names], ["Apellidos", person.surnames],
    ["Nacimiento", `${formatDate(person.birthDate)} (${age} ${age === 1 ? "año" : "años"})`],
    ["De dónde eres", `${person.city}, ${countryName(person.country)}`],
  ];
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
        <h2>Mis datos</h2>
        {facts && (
          <ul className="card list">
            {facts.map(([what, value]) => <li key={what} className="row"><span className="grow secondary">{what}</span><span className="fact">{value}</span></li>)}
          </ul>
        )}
        <p className="secondary">{facts
          ? "Las demás personas solo ven tu primer nombre y tu primer apellido."
          : "Nos faltan tus nombres y apellidos, tu fecha de nacimiento y de dónde eres."}</p>
        <Link className="button quiet" href="/mis-datos">{facts ? "Cambiar mis datos" : "Completar mis datos"}</Link>
      </section>
      <section className="section">
        <h2>Cómo me pueden pagar</h2>
        <PaymentMethods methods={methods} />
        <p className="secondary">Solo las ve quien te debe en un quitt o grupo, cuando va a pagarte.</p>
      </section>
      <section className="section"><h2>Apariencia</h2><ThemePicker theme={readTheme((await cookies()).get("tema")?.value)} /></section>
      {!canSendMail() && (
        <section className="section">
          <h2>Palabra secreta</h2>
          <p className="secondary">{user.secretHint === null
            ? "Aún no tienes una. Sin ella, si olvidas tu contraseña no podrás volver a entrar."
            : `Sirve para elegir otra contraseña si la olvidas. Tu pista: ${user.secretHint}`}</p>
          <Link className="button quiet" href="/palabra-secreta">{user.secretHint === null ? "Elegir mi palabra secreta" : "Cambiar palabra o pista"}</Link>
        </section>
      )}
      <section className="section">
        <h2>Instalar la app</h2>
        <p className="secondary">Tenla con su propio ícono en el teléfono o en el computador.</p>
        <Link className="button quiet" href="/instalar">Instalar QUITT</Link>
      </section>
      <form action={logOut}><button className="button danger">Cerrar sesión</button></form>
    </div>
  );
}
