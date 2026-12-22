import { daysBetween, formatDay } from "./dates";
import { formatMoney } from "./money";
import type { Ledger } from "@/server/ledgers";

export const DAYS_BEFORE = 3;
const DAYS_AFTER = 30;

export type Notice = { key: string; text: string; href: string; link: string };

/** Where a ledger's debts are settled: on its own page, or with its whole group. */
export type NoticeLedger = Ledger & { settle: { name: string; href: string; myBalance: number } };

export function dueWord(days: number, day: string): string {
  return days === 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días, el ${formatDay(day)}`;
}

/** What a user should know today about the recurring expenses of the ledgers they take part in. */
export function findNotices(ledgers: NoticeLedger[], userId: string, today: string): Notice[] {
  const notices: Notice[] = [];
  for (const ledger of ledgers) {
    const names = new Map(ledger.members.map((m) => [m.id, m.name]));
    const me = ledger.members.find((m) => m.userId === userId)?.id;
    if (!me) continue;
    for (const item of ledger.recurring) {
      if (!item.reminders) continue;
      const card = { href: `/periodicos#${item.id}`, link: "Ver el cobro" };
      const days = daysBetween(today, item.nextDue);
      const waiting = item.shares.filter((s) => s.memberId !== item.payerId && !item.advances.some((a) => a.memberId === s.memberId));
      const mine = waiting.find((s) => s.memberId === me);
      if (days <= DAYS_BEFORE && mine) {
        notices.push({ ...card, key: `due-${item.id}`, text: `${item.title} se cobra ${dueWord(days, item.nextDue)}. Tu parte es ${formatMoney(mine.amount)}: págale a ${names.get(item.payerId)}.` });
      } else if (days <= DAYS_BEFORE && item.payerId === me) {
        const people = new Intl.ListFormat("es").format(waiting.map((s) => names.get(s.memberId)!));
        notices.push({ ...card, key: `due-${item.id}`, text: `${item.title} se cobra ${dueWord(days, item.nextDue)}: son ${formatMoney(item.amount)}.${people ? ` Falta el pago de ${people}.` : ""}` });
      }
      const last = ledger.expenses.find((e) => e.recurringId === item.id);
      if (last && ledger.settle.myBalance < 0 && last.payerId !== me && last.shares.some((s) => s.memberId === me) && daysBetween(last.spentOn, today) <= DAYS_AFTER) {
        notices.push({
          key: `late-${item.id}`, href: ledger.settle.href, link: "Resolver",
          text: `${item.title} se cobró el ${formatDay(last.spentOn)}. En ${ledger.settle.name} todavía debes ${formatMoney(ledger.settle.myBalance)}.`,
        });
      }
    }
  }
  return notices;
}
