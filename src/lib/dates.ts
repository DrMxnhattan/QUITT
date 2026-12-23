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

/** The earliest first charge: 10 years before `today`. */
export const oldestCharge = (today: string) => `${Number(today.slice(0, 4)) - 10}${today.slice(4).replace("02-29", "02-28")}`;

/** Every date from `start` to `until`, both included. */
export function occurrences(start: string, frequency: Frequency, until: string): string[] {
  const dates: string[] = [];
  for (let day = start; day <= until; day = nextOccurrence(start, frequency, day)) dates.push(day);
  return dates;
}

/** Whether a charge on `taken` is already the one for `day`: of its same month or year, or of the week that begins on it. */
export function samePeriod(frequency: Frequency, day: string, taken: string): boolean {
  if (frequency !== "weekly") return day.slice(0, frequency === "monthly" ? 7 : 4) === taken.slice(0, frequency === "monthly" ? 7 : 4);
  const days = daysBetween(day, taken);
  return days >= 0 && days < 7;
}

/** The dates from `since` to `today` that have no charge yet. */
export const missingCharges = (since: string, frequency: Frequency, today: string, taken: string[]) =>
  occurrences(since, frequency, today).filter((day) => !taken.some((other) => samePeriod(frequency, day, other)));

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
