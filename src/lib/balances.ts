export type Share = { memberId: string; amount: number };
export type Transfer = { from: string; to: string; amount: number };
export type BalanceInput = {
  memberIds: string[];
  expenses: { payerId: string; amount: number; shares: Share[] }[];
  payments: Transfer[];
  /** What earlier settlements of a whole group added to each balance. */
  adjustments?: Share[];
};

/** Splits whole pesos equally. The pesos left over go one each to the first participants. */
export function splitEqually(amount: number, memberIds: string[]): Share[] {
  if (memberIds.length === 0) throw new Error("splitEqually needs at least one member");
  const base = Math.floor(amount / memberIds.length);
  const rest = amount - base * memberIds.length;
  return memberIds.map((memberId, i) => ({ memberId, amount: base + (i < rest ? 1 : 0) }));
}

/** Positive: the person is owed money. Negative: the person owes money. The values add up to zero. */
export function computeBalances({ memberIds, expenses, payments, adjustments = [] }: BalanceInput): Map<string, number> {
  const balances = new Map(memberIds.map((id) => [id, 0]));
  const add = (id: string, amount: number) => balances.set(id, (balances.get(id) ?? 0) + amount);
  for (const expense of expenses) {
    add(expense.payerId, expense.amount);
    for (const share of expense.shares) add(share.memberId, -share.amount);
  }
  for (const payment of payments) {
    add(payment.from, payment.amount);
    add(payment.to, -payment.amount);
  }
  for (const adjustment of adjustments) add(adjustment.memberId, adjustment.amount);
  return balances;
}

/** Matches the largest debts with the largest credits, so n people need at most n - 1 transfers. */
export function planTransfers(balances: Map<string, number>): Transfer[] {
  const bySize = (a: { left: number }, b: { left: number }) => b.left - a.left;
  const creditors = [...balances].filter(([, v]) => v > 0).map(([id, v]) => ({ id, left: v })).sort(bySize);
  const debtors = [...balances].filter(([, v]) => v < 0).map(([id, v]) => ({ id, left: -v })).sort(bySize);
  const transfers: Transfer[] = [];
  let c = 0;
  let d = 0;
  for (;;) {
    const creditor = creditors[c];
    const debtor = debtors[d];
    if (!creditor || !debtor) return transfers;
    const amount = Math.min(creditor.left, debtor.left);
    transfers.push({ from: debtor.id, to: creditor.id, amount });
    creditor.left -= amount;
    debtor.left -= amount;
    if (creditor.left === 0) c++;
    if (debtor.left === 0) d++;
  }
}
