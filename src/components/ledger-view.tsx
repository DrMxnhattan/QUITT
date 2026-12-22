"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteLedger, removeMember, renameLedger, saveMember } from "@/app/actions";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Expense, Ledger, Member } from "@/server/ledgers";
import { Balance } from "./balance";
import { ExpenseSheet } from "./expense-sheet";
import { NameSheet } from "./name-sheet";

const TABS = { expenses: "Gastos", balances: "Saldos", people: "Personas" } as const;
type Tab = keyof typeof TABS;
type OpenSheet = { kind: "expense"; expense?: Expense } | { kind: "member"; member?: Member } | { kind: "ledger" };

type Props = { ledger: Ledger; myId: string | null; isOwner: boolean; today: string };

export function LedgerView({ ledger, myId, isOwner, today }: Props) {
  const [tab, setTab] = useState<Tab>("expenses");
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const close = () => setSheet(null);

  const names = new Map(ledger.members.map((m) => [m.id, m.name]));
  const spent = ledger.expenses.reduce((sum, e) => sum + e.amount, 0);
  const people = ledger.members.length;

  const describe = (expense: Expense) => {
    const list = expense.shares.map((s) => (s.memberId === myId ? "tú" : names.get(s.memberId)!));
    return expense.shares.length === people ? "Participaron todos" : `Participaron: ${new Intl.ListFormat("es").format(list)}`;
  };

  return (
    <>
      <div className="bar">
        <div>
          <h1>{ledger.name}</h1>
          <p className="secondary">{people} {people === 1 ? "persona" : "personas"}, {formatMoney(spent)} en gastos</p>
          {isOwner && <button className="link" onClick={() => setSheet({ kind: "ledger" })}>Editar cuenta</button>}
        </div>
        <div className="actions">
          <Link className="button quiet" href={`/cuentas/${ledger.id}/resolver`}>Resolver</Link>
          <button className="button" onClick={() => setSheet({ kind: "expense" })}>Agregar gasto</button>
        </div>
      </div>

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
                    <button className="row" onClick={() => setSheet({ kind: "expense", expense })}>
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
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="side stack">
          <section className="section" data-open={tab === "balances"}>
            <h2>Saldos</h2>
            <ul className="card list">
              {ledger.members.map((m) => (
                <li key={m.id} className="row">
                  <span className="grow">{m.id === myId ? "Tú" : m.name}</span>
                  <Balance amount={ledger.balances[m.id] ?? 0} signed />
                </li>
              ))}
            </ul>
          </section>
          <section className="section" data-open={tab === "people"}>
            <h2>Personas</h2>
            <ul className="card list">
              {ledger.members.map((m) => (
                <li key={m.id}>
                  <button className="row" onClick={() => setSheet({ kind: "member", member: m })}>
                    <span className={`avatar${m.userId ? " linked" : ""}`} aria-hidden="true">{[...m.name][0]?.toUpperCase()}</span>
                    <span className="grow">
                      <span>{m.name}</span>
                      <span className="secondary">{m.id === myId ? "Eres tú" : m.userId ? "Con usuario" : "Sin usuario todavía"}</span>
                    </span>
                    <span className="secondary">Editar</span>
                  </button>
                </li>
              ))}
            </ul>
            <button className="button quiet" onClick={() => setSheet({ kind: "member" })}>Agregar persona</button>
          </section>
        </div>
      </div>

      {sheet?.kind === "expense" && (
        <ExpenseSheet ledgerId={ledger.id} members={ledger.members} myId={myId} today={today} expense={sheet.expense} onClose={close} />
      )}
      {sheet?.kind === "member" && (
        <NameSheet title={sheet.member ? "Editar persona" : "Agregar persona"} initial={sheet.member?.name} onClose={close}
          onSave={(name) => saveMember(ledger.id, sheet.member?.id ?? null, name)}
          remove={sheet.member && sheet.member.userId !== ledger.ownerId
            ? { label: "Quitar de la cuenta", confirm: "Toca otra vez para quitarla", run: () => removeMember(ledger.id, sheet.member!.id) }
            : undefined} />
      )}
      {sheet?.kind === "ledger" && (
        <NameSheet title="Editar cuenta" initial={ledger.name} onClose={close} onSave={(name) => renameLedger(ledger.id, name)}
          remove={{ label: "Eliminar cuenta", confirm: "Se borrarán todos sus gastos. Toca otra vez", run: () => deleteLedger(ledger.id) }} />
      )}
    </>
  );
}
