import Link from "next/link";
import { Balance, balanceWord } from "@/components/balance";
import { InstallCard } from "@/components/install";
import { LedgerList } from "@/components/ledger-list";
import { NewGroup } from "@/components/new-group";
import { NewLedger } from "@/components/new-ledger";
import { Notices } from "@/components/notices";
import { canSendMail } from "@/server/mail";
import { myGroups, myLedgers, myNotices } from "@/server/queries";
import { requireUser } from "@/server/session";

export default async function HomePage() {
  const user = await requireUser();
  const groups = await myGroups();
  const ledgers = (await myLedgers()).filter((ledger) => !ledger.groupId);
  const total = [...groups, ...ledgers].reduce((sum, { myBalance }) => sum + myBalance, 0);
  const isEmpty = groups.length + ledgers.length === 0;
  return (
    <div className="stack">
      <div className="bar">
        <h1>QUITT</h1>
        <div className="actions"><NewGroup /><NewLedger groups={groups.map(({ id, name }) => ({ id, name }))} /></div>
      </div>
      {user.secretHint === null && !canSendMail() && (
        <section className="card padded section">
          <h2>Elige tu palabra secreta</h2>
          <p className="secondary">Si olvidas tu contraseña, es la única forma de volver a entrar.</p>
          <div className="actions"><Link className="button quiet" href="/palabra-secreta">Elegirla</Link></div>
        </section>
      )}
      <Notices notices={await myNotices()} />
      <InstallCard />
      {isEmpty ? (
        <section className="card padded section">
          <h2>Haz tu primer quitt</h2>
          <p className="secondary">Un quitt es una lista de gastos compartidos. Ponle un nombre, escribe quiénes participan y empieza a registrar gastos. Si es un viaje con varios quitts, crea primero un grupo.</p>
        </section>
      ) : (
        <section className="card padded">
          <p className="secondary">Tu saldo total</p>
          <p><Balance amount={total} large /></p>
          <p className="secondary">{total > 0 ? "A tu favor" : total < 0 ? "Por pagar" : "Estás en cero"}</p>
        </section>
      )}
      {groups.length > 0 && (
        <section className="section">
          <h2>Grupos</h2>
          <div className="tiles">
            {groups.map((group) => (
              <Link key={group.id} className="card tile" href={`/grupos/${group.id}`}>
                <span>
                  <span className="tile-name">{group.name}</span>
                  <span className="secondary">{group.ledgers.length} {group.ledgers.length === 1 ? "quitt" : "quitts"}, {group.people.length} {group.people.length === 1 ? "persona" : "personas"}</span>
                </span>
                <span className="bar"><span className="secondary">{balanceWord(group.myBalance)}</span><Balance amount={group.myBalance} /></span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {ledgers.length > 0 && (
        <section className="section"><h2>{groups.length > 0 ? "Quitts sueltos" : "Quitts"}</h2><LedgerList ledgers={ledgers} /></section>
      )}
    </div>
  );
}
