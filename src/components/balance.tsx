import { formatMoney, formatSigned } from "@/lib/money";

const tone = (amount: number) => (amount > 0 ? "positive" : amount < 0 ? "negative" : "zero");

export function Balance({ amount, signed = false, large = false }: { amount: number; signed?: boolean; large?: boolean }) {
  return <span className={`money ${tone(amount)}${large ? " large" : ""}`}>{signed ? formatSigned(amount) : formatMoney(amount)}</span>;
}

export const balanceWord = (amount: number) => (amount > 0 ? "Te deben" : amount < 0 ? "Debes" : "En cero");
