import Link from "next/link";
import { PaymentMethods } from "@/components/payment-methods";
import { Welcome } from "@/components/welcome";
import { safeNext } from "@/lib/next-path";
import { getDb } from "@/server/db";
import { methodsOf } from "@/server/payment-methods";
import { requireUser } from "@/server/session";

export const metadata = { title: "Cómo te pueden pagar" };

/** Right after registering, and before the secret word. `next` is where to go after both. */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNext((await searchParams).next);
  const user = await requireUser();
  const methods = (await methodsOf(await getDb(), [user.id])).get(user.id)!;
  const hasSome = methods.length > 0;
  return (
    <Welcome title="¿Cómo te pueden pagar?"
      text="Registra tus llaves, cuentas u otras formas de pago. Solo las ve quien te debe, cuando va a pagarte. Es opcional y puedes cambiarlas después en Mi cuenta.">
      <PaymentMethods methods={methods} />
      <Link className={hasSome ? "button" : "link"} href={user.secretHint !== null ? next : next === "/" ? "/palabra-secreta" : { pathname: "/palabra-secreta", query: { next } }}>
        {hasSome ? "Continuar" : "Ahora no"}
      </Link>
    </Welcome>
  );
}
