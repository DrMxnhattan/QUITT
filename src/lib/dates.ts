/** Today in Colombia, as YYYY-MM-DD. */
export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

export const FREQUENCIES = { weekly: "Cada semana", monthly: "Cada mes", yearly: "Cada año" } as const;
export type Frequency = keyof typeof FREQUENCIES;

const DAY = 24 * 60 * 60 * 1000;
const parse = (day: string) => new Date(day + "T00:00:00Z");
const print = (date: Date) => date.toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) => Math.round((parse(to).getTime() - parse(from).getTime()) / DAY);
export const addDays = (day: string, days: number) => print(new Date(parse(day).getTime() + days * DAY));

/** The first date after `after` in the series that began on `start`. A short month uses its last day. */
export function nextOccurrence(start: string, frequency: Frequency, after: string): string {
  if (frequency === "weekly") return addDays(start, 7 * (Math.floor(Math.max(0, daysBetween(start, after)) / 7) + 1));
  const first = parse(start);
  const last = parse(after);
  const step = frequency === "monthly" ? 1 : 12;
  const months = (last.getUTCFullYear() - first.getUTCFullYear()) * 12 + last.getUTCMonth() - first.getUTCMonth();
  for (let n = Math.max(1, Math.floor(months / step)); ; n++) {
    const month = first.getUTCMonth() + n * step;
    const lastDay = new Date(Date.UTC(first.getUTCFullYear(), month + 1, 0)).getUTCDate();
    const day = print(new Date(Date.UTC(first.getUTCFullYear(), month, Math.min(first.getUTCDate(), lastDay))));
    if (day > after) return day;
  }
}

/** Such as "28 de diciembre". */
export function formatDay(day: string): string {
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", timeZone: "UTC" }).format(parse(day));
}

export function formatDate(day: string): string {
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    parse(day),
  );
}

/** Such as "22 de diciembre, 4:05 p. m.". */
export function formatMoment(instant: Date): string {
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }).format(instant);
}

export function formatInstant(instant: Date): string {
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", timeZone: "America/Bogota" }).format(instant);
}
