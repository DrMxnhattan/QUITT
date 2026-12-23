import { splitEqually, type Share } from "./balances";
import { UserError } from "./errors";
import { formatMoney } from "./money";

/** In equal parts, with some people counting more than once, or with an amount for each person. */
export const SPLIT_MODES = ["equal", "parts", "amounts"] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];
export type ExpenseShare = Share & {
  /** How many times this person counts, when it is split by parts. */
  parts: number | null;
};
/** `values` has each person's parts or pesos. */
export type Split = { participantIds: string[]; mode?: SplitMode; values?: Record<string, number> };

/** What to keep of a split, to work it out again for each charge. */
export const valueOf = (mode: SplitMode, share: ExpenseShare): number | null =>
  mode === "equal" ? null : mode === "parts" ? share.parts : share.amount;

/** The other way round, from what was kept of each person. */
export const splitFrom = (mode: SplitMode, people: { memberId: string; value: number | null }[]): Split =>
  ({ participantIds: people.map((p) => p.memberId), mode, values: Object.fromEntries(people.map((p) => [p.memberId, p.value ?? 0])) });

export const MAX_PARTS = 99;

/** Splits whole pesos in proportion to each one's parts. The pesos left over go one each to the first participants. */
export function splitByParts(amount: number, people: { memberId: string; parts: number }[]): Share[] {
  const total = people.reduce((sum, p) => sum + p.parts, 0);
  const shares = people.map(({ memberId, parts }) => ({ memberId, amount: Math.floor((amount * parts) / total) }));
  const rest = amount - shares.reduce((sum, s) => sum + s.amount, 0);
  return shares.map((share, i) => ({ ...share, amount: share.amount + (i < rest ? 1 : 0) }));
}

/** Those without an amount of their own share what is left equally. */
export function fillAmounts(amount: number, memberIds: string[], own: Record<string, number>): Share[] {
  const rest = amount - memberIds.reduce((sum, id) => sum + (own[id] ?? 0), 0);
  const free = memberIds.filter((id) => own[id] === undefined);
  const filled = new Map(free.length ? splitEqually(Math.max(rest, 0), free).map((s) => [s.memberId, s.amount]) : []);
  return memberIds.map((memberId) => ({ memberId, amount: own[memberId] ?? filled.get(memberId)! }));
}

/** What each person owes. `memberIds` gives the order, so the pesos left over always go to the same people. */
export function sharesOf(amount: number, memberIds: string[], { participantIds, mode = "equal", values = {} }: Split): ExpenseShare[] {
  const chosen = memberIds.filter((id) => participantIds.includes(id));
  if (chosen.length === 0) throw new UserError("Elige al menos una persona que haya participado.");
  if (mode === "equal") return splitEqually(amount, chosen).map((share) => ({ ...share, parts: null }));
  if (mode === "parts") {
    const people = chosen.map((memberId) => ({ memberId, parts: values[memberId] ?? 0 }));
    if (!people.every((p) => Number.isInteger(p.parts) && p.parts >= 1 && p.parts <= MAX_PARTS)) throw new UserError(`Usa entre 1 y ${MAX_PARTS} partes por persona.`);
    return splitByParts(amount, people).map((share, i) => ({ ...share, parts: people[i]!.parts }));
  }
  const shares = chosen.map((memberId) => ({ memberId, amount: values[memberId] ?? 0, parts: null })).filter((share) => share.amount !== 0);
  const total = shares.reduce((sum, s) => sum + s.amount, 0);
  if (total !== amount || shares.some((s) => s.amount < 0)) {
    throw new UserError(`Los valores de cada persona suman ${formatMoney(total)} y el gasto es de ${formatMoney(amount)}.`);
  }
  return shares;
}
