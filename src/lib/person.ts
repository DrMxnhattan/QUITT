import { plain } from "./secret-word";

/** What a person writes about themselves. */
export type PersonInput = { names: string; surnames: string; /** YYYY-MM-DD. */ birthDate: string; country: string; city: string };

/** They belong to the word after them, as in "De la Cruz". */
const PARTICLES = new Set("DE DEL LA LAS LOS Y SAN SANTA DA DAS DO DOS DI VAN VON DER DEN".split(" "));

/** Separates names or surnames by their spaces, in capitals. Whatever goes beyond `max` stays in the last one, so nothing is lost. */
export function splitName(text: string, max: number): string[] {
  const parts: string[] = [];
  let particles: string[] = [];
  for (const word of text.normalize("NFC").toLocaleUpperCase("es-CO").split(/\s+/).filter(Boolean)) {
    particles.push(word);
    if (PARTICLES.has(word)) continue;
    parts.push(particles.join(" "));
    particles = [];
  }
  if (particles.length > 0) parts.push(particles.join(" "));
  return parts.length > max ? [...parts.slice(0, max - 1), parts.slice(max - 1).join(" ")] : parts;
}

/** How a person is kept. `name` is the short one that others see. */
export function personColumns({ names, surnames, birthDate, country, city }: PersonInput) {
  const [firstName = "", secondName = null, thirdName = null] = splitName(names, 3);
  const [firstSurname = "", secondSurname = null] = splitName(surnames, 2);
  return {
    name: `${firstName} ${firstSurname}`.slice(0, 60).trim(),
    firstName, secondName, thirdName, firstSurname, secondSurname, birthDate, country, city: city.replace(/\s+/g, " ").trim(),
  };
}
export type PersonColumns = ReturnType<typeof personColumns>;

export const joinNames = (...parts: (string | null)[]) => parts.filter(Boolean).join(" ");

/** Full years on `day`. Both are YYYY-MM-DD. */
export const ageOn = (day: string, birthDate: string) =>
  Number(day.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (day.slice(5) < birthDate.slice(5) ? 1 : 0);

export const OLDEST_BIRTH = "1900-01-01";
export const isBirthDate = (day: string, today: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= OLDEST_BIRTH && day <= today;

/** The only name of a list that can be theirs: their whole name, or just how it begins, as friends write it. */
export function findOwnName<T extends { name: string }>(list: T[], ownName: string): T | undefined {
  const words = (name: string) => name.split(/\s+/).map(plain).filter(Boolean);
  const own = words(ownName);
  const exact = list.filter(({ name }) => plain(name) === plain(ownName));
  const found = exact.length > 0 ? exact : list.filter(({ name }) => words(name).length > 0 && words(name).every((word, i) => word === own[i]));
  return found.length === 1 ? found[0] : undefined;
}
