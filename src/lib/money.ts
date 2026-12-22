export const MAX_AMOUNT = 1_000_000_000_000;

/** Formats whole Colombian pesos, without a sign: "$ 120.000". */
export function formatMoney(amount: number): string {
  return "$ " + Math.abs(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatSigned(amount: number): string {
  const sign = amount > 0 ? "+" : amount < 0 ? "−" : "";
  return sign + formatMoney(amount);
}

/** Reads what a person types, such as "150.000" or "$ 150 000", as whole pesos. */
export function parseMoney(text: string): number {
  const digits = text.replace(/\D/g, "").slice(0, 13);
  return digits ? Number(digits) : 0;
}
