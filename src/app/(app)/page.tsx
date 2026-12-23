import Link from "next/link";
import { Balance, balanceWord } from "@/components/balance";
import { InstallCard } from "@/components/install";
import { LedgerList } from "@/components/ledger-list";
import { NewGroup } from "@/components/new-group";
import { NewLedger } from "@/components/new-ledger";
import { Notices } from "@/components/notices";
import { formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { canSendMail } from "@/server/mail";
import { myGroupChoices, myGroups, myLedgers, myNotices } from "@/server/queries";
import { requireUser } from "@/server/session";

export default async function HomePage() {
  const user = await requireUser();
  const groups = await myGroups();
  const all = await myLedgers();
  const ledgers = all.filter((ledger) => !ledger.groupId);
  const recurring = all.filter((ledger) => ledger.canEdit).flatMap((ledger) => ledger.recurring.map((item) => ({ item, ledger })))
    .sort((a, b) => a.item.nextDue.localeCompare(b.item.nextDue));
  const total = [...groups, ...ledgers].reduce((sum, { myBalance }) => sum + myBalance, 0);
  const isEmpty = groups.length + ledgers.length === 0;
  return (
    <div className="stack">
      <div className="bar">
        <h1>QUITT</h1>
        <div className="actions"><NewGroup /><NewLedger groups={await myGroupChoices()} /></div>
      </div>
      {user.secretHint === null && !canSendMail() && (
        <section className="card padded section">
          <h2>Elige tu palabra secreta</h2>
          <p className="secondary">Si olvidas tu contraseña, es la única forma de volver a entrar.</p>
          <div className="actions"><Link className="button quiet" href="/palabra-secreta">Elegirla</Link></div>
        </section>
      )}
      {!user.hasPerson && (
        <section className="card padded section">
          <h2>Completa tus datos</h2>
          <p className="secondary">Nos faltan tus nombres y apellidos, tu fecha de nacimiento y de dónde eres.</p>
          <div className="actions"><Link className="button quiet" href="/mis-datos">Completarlos</Link></div>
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
      {!isEmpty && (
        <>
          <section className="section">
            <h2>Grupos</h2>
            {groups.length === 0 ? <p className="card padded secondary">Un grupo reúne varios quitts, por ejemplo los de un viaje, para resolverlos juntos.</p> : (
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
            )}
          </section>
          <section className="section">
            <h2>Quitts</h2>
            {ledgers.length === 0 ? <p className="card padded secondary">Aquí salen los quitts que no están en un grupo.</p> : <LedgerList ledgers={ledgers} />}
          </section>
          <section className="section">
            <div className="bar"><h2>Periódicos</h2><Link className="link" href="/periodicos">Ver y agregar</Link></div>
            {recurring.length === 0 ? <p className="card padded secondary">Lo que pagan cada semana, mes o año, como un plan de música o el internet.</p> : (
              <ul className="card list">
                {recurring.map(({ item, ledger }) => (
                  <li key={item.id}>
                    <Link className="row" href={`/periodicos#${item.id}`}>
                      <span className="grow">
                        <span className="strong">{item.title}</span>
                        <span className="secondary">{ledger.name}, próximo cobro el {formatDay(item.nextDue)}</span>
                      </span>
                      <span className="money">{formatMoney(item.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
