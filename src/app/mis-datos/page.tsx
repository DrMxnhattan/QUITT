import { PersonForm } from "@/components/person-form";
import { Welcome } from "@/components/welcome";
import { countries } from "@/lib/countries";
import { today } from "@/lib/dates";
import { getDb } from "@/server/db";
import { personOf } from "@/server/person";
import { requireUser } from "@/server/session";

export const metadata = { title: "Mis datos" };

export default async function Page() {
  const user = await requireUser();
  const person = await personOf(await getDb(), user);
  return (
    <Welcome title={person ? "Cambia tus datos" : "Completa tus datos"}
      text={`Ahora apareces como ${user.name}. Al guardar, apareces con tu primer nombre y tu primer apellido en los quitts y grupos nuevos. En los que ya tienes no cambia nada.`}>
      <PersonForm values={person} countries={countries()} today={today()} />
    </Welcome>
  );
}
