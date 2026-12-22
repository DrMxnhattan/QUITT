export const MIN_WORD = 6;

/** What counts of a secret word: not its accents, capitals or spaces, which people forget. */
export const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Why this word cannot be used, if it cannot. */
export function wordProblem(word: string, hint: string, person: { name: string; email: string }): string | null {
  const secret = plain(word);
  if (secret.length < MIN_WORD) return `Usa al menos ${MIN_WORD} letras o números en la palabra secreta.`;
  if (new Set(secret).size < 3) return "Elige una palabra menos fácil de adivinar.";
  if (plain(hint).includes(secret)) return "La pista no puede contener la palabra secreta.";
  if (plain(person.name).includes(secret) || plain(person.email).includes(secret)) return "No uses tu nombre ni tu correo como palabra secreta.";
  return null;
}
