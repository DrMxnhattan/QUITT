import { formatMoney, formatSigned } from "@/lib/money";

const tone = (amount: number) => (amount > 0 ? "positive" : amount < 0 ? "negative" : "zero");

type Props = { amount: number; large?: boolean };

/** The reader's own balance, beside the word that explains it. Green is what others owe them. */
export function Balance({ amount, large = false }: Props) {
  return <span className={`money ${tone(amount)}${large ? " large" : ""}`}>{formatMoney(amount)}</span>;
}

/**
 * Each person's balance in the lists of a ledger or a group. By the owner's choice it is shown the other way around
 * from the rest of the code: "−" and orange for what others owe the person, "+" and green for what the person owes.
 */
export function PersonBalance({ amount }: { amount: number }) {
  return <span className={`money ${tone(-amount)}`}>{formatSigned(-amount)}</span>;
}

export const balanceWord = (amount: number) => (amount > 0 ? "Te deben" : amount < 0 ? "Debes" : "En cero");
