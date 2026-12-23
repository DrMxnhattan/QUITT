import { formatMoney, formatSigned } from "@/lib/money";

const tone = (amount: number) => (amount > 0 ? "positive" : amount < 0 ? "negative" : "zero");

/**
 * `amount` is positive when the person is owed money, as everywhere else in the code. It is shown the other way
 * around, by the owner's choice: "−" and orange for what others still owe them, "+" and green for what they owe.
 */
export function Balance({ amount, signed = false, large = false }: { amount: number; signed?: boolean; large?: boolean }) {
  const shown = -amount;
  return <span className={`money ${tone(shown)}${large ? " large" : ""}`}>{signed ? formatSigned(shown) : formatMoney(shown)}</span>;
}

export const balanceWord = (amount: number) => (amount > 0 ? "Te deben" : amount < 0 ? "Debes" : "En cero");
