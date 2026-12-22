export const PAYMENT_TYPES = ["Llave Bre-B", "Nequi", "Daviplata", "Cuenta bancaria", "Enlace de pago", "Datáfono", "Efectivo"] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

/** These happen in person, so there is nothing to copy. */
export const isInPerson = (type: string) => type === "Datáfono" || type === "Efectivo";

/** A run of digits that passes the check of Visa, Mastercard and the like. Whoever has to pay never needs it. */
export function hasCardNumber(text: string): boolean {
  return (text.match(/\d(?:[ .-]?\d){14,}/g) ?? []).some((run) => {
    const digits = run.replace(/\D/g, "");
    if (!/^(3[47]\d{13}|[2-6]\d{15})$/.test(digits)) return false;
    const sum = [...digits].reverse().reduce((total, digit, i) => {
      const n = Number(digit) * (i % 2 ? 2 : 1);
      return total + (n > 9 ? n - 9 : n);
    }, 0);
    return sum % 10 === 0;
  });
}
