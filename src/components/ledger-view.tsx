"use client";

import Link from "next/link";
import { useState } from "react";
import { removeMember, replaceExpiredInvite, saveMember, unlinkMember } from "@/app/actions";
import { FREQUENCIES, formatDate, formatDay, formatInstant } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Expense, Ledger, Member } from "@/server/ledgers";
import { PersonBalance } from "./balance";
import { ExpenseSheet } from "./expense-sheet";
import { InviteButton } from "./invite-button";
import { LedgerSheet } from "./ledger-sheet";
import { RecurringSheet } from "./recurring-sheet";
import { NameSheet } from "./name-sheet";
import type { Extra } from "./sheet";

const TABS = { expenses: "Gastos", balances: "Saldos", people: "Personas" } as const;
type Tab = keyof typeof TABS;
type OpenSheet = { kind: "expense"; expense?: Expense } | { kind: "member"; member?: Member } | { kind: "ledger" } | { kind: "recurring" };

type Props = { ledger: Ledger; myId: string | null; isOwner: boolean; groups: { id: string; name: string }[]; groupPeople: string[]; today: string };

export function LedgerView({ ledger, myId, isOwner, groups, groupPeople, today }: Props) {
  const [tab, setTab] = useState<Tab>("expenses");
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const close = () => setSheet(null);

  const names = new Map(ledger.members.map((m) => [m.id, m.name]));
  const spent = ledger.expenses.reduce((sum, e) => sum + e.amount, 0);
  const people = ledger.members.length;

  const memberExtras = (member?: Member): Extra[] => {
    if (!member || member.userId === ledger.ownerId) return [];
    const remove = { label: "Quitar del quitt", confirm: ledger.groupId ? "Seguirá en el grupo. Toca otra vez" : "Toca otra vez para quitarla", run: () => removeMember(ledger.id, member.id) };
    const unlink = { label: "Desasociar su usuario", confirm: "Dejará de ver el quitt. Toca otra vez", run: () => unlinkMember(ledger.id, member.id) };
    return isOwner && member.userId ? [unlink, remove] : [remove];
  };

  const describe = (expense: Expense) => {
    const list = expense.shares.map((s) => (s.memberId === myId ? "tú" : names.get(s.memberId)!));
    const who = expense.shares.length === people ? "Participaron todos" : `Participaron: ${new Intl.ListFormat("es").format(list)}`;
    return who + { equal: "", parts: ". Dividido por partes", amounts: ". Dividido por importes" }[expense.split];
  };

  return (
    <>
      <div className="bar">
        <div>
          <h1>{ledger.name}</h1>
          <p className="secondary">{people} {people === 1 ? "persona" : "personas"}, {formatMoney(spent)} en gastos</p>
          {isOwner && <button className="link" onClick={() => setSheet({ kind: "ledger" })}>Editar quitt</button>}
        </div>
        <div className="actions">
          <Link className="button quiet" href={`/cuentas/${ledger.id}/resolver`}>Resolver</Link>
          {ledger.canEdit && <button className="button" onClick={() => setSheet({ kind: "expense" })}>Agregar gasto</button>}
        </div>
      </div>

      {!ledger.canEdit && <p className="card padded secondary">No participas en este quitt. Lo ves porque es del mismo grupo.</p>}

      <div className="segments only-phone" role="group" aria-label="Qué ver">
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{TABS[key]}</button>
        ))}
      </div>

      <div className="columns">
        <section className="section wide" data-open={tab === "expenses"}>
          <h2>Gastos</h2>
          {ledger.expenses.length === 0 ? (
            <p className="card padded secondary">Todavía no hay gastos. Agrega el primero y elige quién participó.</p>
          ) : (
            <ul className="card list">
              {ledger.expenses.map((expense) => {
                const mine = expense.shares.find((s) => s.memberId === myId);
                return (
                  <li key={expense.id}>
                    <button className="row" disabled={!ledger.canEdit} onClick={() => setSheet({ kind: "expense", expense })}>
                      <span className="grow">
                        <span className="strong">{expense.title}</span>
                        <span className="secondary">{expense.payerId === myId ? "Pagaste tú" : `Pagó ${names.get(expense.payerId)}`}, {formatDate(expense.spentOn)}</span>
                        <span className="secondary">{describe(expense)}</span>
                      </span>
                      <span className="end">
                        <span className="money">{formatMoney(expense.amount)}</span>
                        <span className="secondary">{mine ? `Tu parte ${formatMoney(mine.amount)}` : "No participaste"}</span>
                      </span>
                    </button>
                    {(expense.receipt || expense.recurringId || expense.transferReceipts.length > 0) && (
                      <div className="receipt actions">
                        {expense.receipt && <a className="link" href={`/soportes/${expense.id}`} target="_blank" aria-label={`Ver soporte de ${expense.title}`}>Ver soporte</a>}
                        {(expense.recurringId || expense.transferReceipts.length > 0) && <Link className="link" href={`/cuentas/${ledger.id}/cobros/${expense.id}`}>Pagos de cada persona</Link>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {(ledger.canEdit || ledger.recurring.length > 0) && <h2 className="spaced">Pagos periódicos</h2>}
          {ledger.recurring.length > 0 && (
            <ul className="card list">
              {ledger.recurring.map((item) => (
                <li key={item.id}>
                  <Link className="row" href={`/periodicos#${item.id}`}>
                    <span className="grow">
                      <span className="strong">{item.title}</span>
                      <span className="secondary">{FREQUENCIES[item.frequency]}, próximo cobro el {formatDay(item.nextDue)}</span>
                    </span>
                    <span className="money">{formatMoney(item.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {ledger.canEdit && <button className="button quiet" onClick={() => setSheet({ kind: "recurring" })}>Agregar pago periódico</button>}
          <Link className="link" href={`/cuentas/${ledger.id}/actividad`}>Ver quién ha hecho cambios</Link>
        </section>

        <div className="side stack">
          <section className="section" data-open={tab === "balances"}>
            <h2>Saldos</h2>
            <ul className="card list">
              {ledger.members.map((m) => (
                <li key={m.id} className="row">
                  <span className="grow">{m.id === myId ? "Tú" : m.name}</span>
                  <PersonBalance amount={ledger.balances[m.id] ?? 0} />
                </li>
              ))}
            </ul>
          </section>
          <section className="section" data-open={tab === "people"}>
            <h2>Personas</h2>
            <ul className="card list">
              {ledger.members.map((m) => (
                <li key={m.id}>
                  <button className="row" disabled={!ledger.canEdit} onClick={() => setSheet({ kind: "member", member: m })}>
                    <span className={`avatar${m.userId ? " linked" : ""}`} aria-hidden="true">{[...m.name][0]?.toUpperCase()}</span>
                    <span className="grow">
                      <span>{m.name}</span>
                      <span className="secondary">{m.id === myId ? "Eres tú" : m.userId ? "Con usuario" : "Sin usuario todavía"}</span>
                    </span>
                    {ledger.canEdit && <span className="secondary">Editar</span>}
                  </button>
                </li>
              ))}
            </ul>
            {ledger.canEdit && <InviteButton name={ledger.name} code={ledger.inviteCode} expires={formatInstant(ledger.inviteExpiresAt)} onCreate={() => replaceExpiredInvite(ledger.id)} />}
            {ledger.canEdit && <button className="button quiet" onClick={() => setSheet({ kind: "member" })}>Agregar persona</button>}
          </section>
        </div>
      </div>

      {sheet?.kind === "expense" && (
        <ExpenseSheet ledgerId={ledger.id} members={ledger.members} myId={myId} today={today} expense={sheet.expense} onClose={close} />
      )}
      {sheet?.kind === "recurring" && <RecurringSheet ledgers={[{ id: ledger.id, name: ledger.name, members: ledger.members, myId }]} ledgerId={ledger.id} today={today} onClose={close} />}
      {sheet?.kind === "member" && (
        <NameSheet title={sheet.member ? "Editar persona" : "Agregar persona"} initial={sheet.member?.name} onClose={close} suggestions={sheet.member ? [] : groupPeople}
          onSave={(name) => saveMember(ledger.id, sheet.member?.id ?? null, name)}
          extras={memberExtras(sheet.member)} />
      )}
      {sheet?.kind === "ledger" && (
        <LedgerSheet ledger={ledger} groups={groups} onClose={close} />
      )}
    </>
  );
}
