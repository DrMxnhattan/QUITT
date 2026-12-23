import { NewRecurring } from "@/components/new-recurring";
import { Notices } from "@/components/notices";
import { RecurringCard } from "@/components/recurring-card";
import { today } from "@/lib/dates";
import { getDb } from "@/server/db";
import { methodsOf } from "@/server/payment-methods";
import { myLedgers, myNotices } from "@/server/queries";
import { requireUser } from "@/server/session";

export const metadata = { title: "Periódicos" };

export default async function RecurringPage() {
  const user = await requireUser();
  const ledgers = (await myLedgers()).filter((ledger) => ledger.canEdit);
  const choices = ledgers.map(({ id, name, members }) => ({ id, name, members, myId: members.find((m) => m.userId === user.id)?.id ?? null }));
  const items = ledgers.flatMap((ledger, i) => ledger.recurring.map((item) => {
    const choice = choices[i]!;
    const owes = item.payerId !== choice.myId && item.shares.some((s) => s.memberId === choice.myId) && !item.advances.some((a) => a.memberId === choice.myId);
    const charges = ledger.expenses.filter((e) => e.recurringId === item.id)
      .map((e) => ({ id: e.id, spentOn: e.spentOn, amount: e.amount, receipts: e.transferReceipts.length }));
    return { item, charges, ledger: choice, payer: owes ? (ledger.members.find((m) => m.id === item.payerId)?.userId ?? null) : null, owes };
  })).sort((a, b) => a.item.nextDue.localeCompare(b.item.nextDue));
  const methods = await methodsOf(await getDb(), items.flatMap((i) => i.payer ?? []));

  return (
    <div className="stack">
      <div className="bar"><h1>Periódicos</h1><NewRecurring ledgers={choices} today={today()} /></div>
      <Notices notices={await myNotices()} />
      {items.length === 0 ? (
        <section className="card padded section">
          <h2>Comparte tus suscripciones</h2>
          <p className="secondary">Agrega lo que pagan cada semana, mes o año, como un plan de música o el internet. En la fecha del cobro se vuelve un gasto, y aquí ves quién ya pagó.</p>
        </section>
      ) : (
        <div className="cards">
          {items.map(({ item, charges, ledger, payer, owes }) => (
            <RecurringCard key={item.id} item={item} ledger={ledger} today={today()} charges={charges} payOptions={owes ? ((payer && methods.get(payer)) || []) : null} />
          ))}
        </div>
      )}
    </div>
  );
}
