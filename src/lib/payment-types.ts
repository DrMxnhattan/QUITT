export const PAYMENT_TYPES = ["Llave Bre-B", "Nequi", "Daviplata", "Cuenta bancaria", "Enlace de pago", "Datáfono", "Efectivo"] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

/** These happen in person, so there is nothing to copy. */
export const isInPerson = (type: string) => type === "Datáfono" || type === "Efectivo";
