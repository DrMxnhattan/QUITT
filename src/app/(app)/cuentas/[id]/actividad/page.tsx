import Link from "next/link";
import { Icon } from "@/components/icon";
import { formatMoment } from "@/lib/dates";
import { activityOf } from "@/server/activity";
import { getDb } from "@/server/db";
import { myLedger } from "@/server/queries";

export const metadata = { title: "Cambios" };

export default async function ActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const { ledger, user } = await myLedger((await params).id);
  const items = await activityOf(await getDb(), ledger.id);
  return (
    <div className="stack narrow">
      <Link className="back" href={`/cuentas/${ledger.id}`}><Icon name="back" />{ledger.name}</Link>
      <div>
        <h1>Cambios</h1>
        <p className="secondary">Quién agregó, cambió o eliminó algo en esta cuenta. Esta lista no se puede cambiar.</p>
      </div>
      {items.length === 0 ? <p className="card padded secondary">Aquí aparecerán los cambios que se hagan desde hoy.</p> : (
        <ul className="card list">
          {items.map((item) => (
            <li key={item.id} className="row">
              <span className="grow">
                <span>{item.actor && <span className="strong">{item.userId === user.id ? `${item.actor} (tú)` : item.actor} </span>}{item.summary}</span>
                <span className="secondary">{formatMoment(item.createdAt)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
