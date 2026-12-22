import Link from "next/link";
import { redirect } from "next/navigation";
import { JoinForm } from "@/components/join-form";
import { getDb } from "@/server/db";
import { mustVerify } from "@/server/accounts";
import { findInvite } from "@/server/invites";
import { currentUser } from "@/server/session";

export const metadata = { title: "Invitación", robots: { index: false } };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await currentUser();
  if (user && mustVerify(user)) redirect(`/verificar?next=${encodeURIComponent(`/unirse/${code}`)}`);
  const invite = await findInvite(await getDb(), code, user?.id ?? null);

  if (!invite) {
    return (
      <main className="welcome">
        <div className="stack">
          <h1>Este enlace ya no sirve</h1>
          <p className="secondary">Pídele uno nuevo a quien te invitó.</p>
          <Link className="button" href="/">Ir al inicio</Link>
        </div>
      </main>
    );
  }
  if (invite.members.some((m) => m.isMe)) redirect(`/cuentas/${invite.ledgerId}`);

  const next = `/unirse/${code}`;
  return (
    <main className="welcome">
      <div className="stack">
        <div>
          <p className="secondary">{invite.ownerName} te invitó a</p>
          <h1>{invite.ledgerName}</h1>
        </div>
        {user ? (
          <JoinForm code={code} members={invite.members.map(({ id, name, taken }) => ({ id, name, taken }))} suggestion={user.name} />
        ) : (
          <>
            <p className="secondary">Entra con tu usuario para elegir tu nombre en la lista y ver los gastos.</p>
            <Link className="button" href={{ pathname: "/registro", query: { next } }}>Crear mi usuario</Link>
            <Link className="button quiet" href={{ pathname: "/entrar", query: { next } }}>Ya tengo usuario</Link>
          </>
        )}
      </div>
    </main>
  );
}
