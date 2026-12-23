import "server-only";
import { eq } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import { joinNames } from "@/lib/person";
import { plain, wordProblem } from "@/lib/secret-word";
import { checkLogin, type User } from "./auth";
import type { Db } from "./db";
import { forget, giveBack, spend } from "./limits";
import { hashPassword, verifyPassword } from "./passwords";
import { emailTokens, sessions, users } from "./schema";

const DAY = 24 * 60;

/** `password` is null when they have just typed it to sign in. */
export async function setSecret(db: Db, user: User, input: { word: string; hint: string }, password: string | null, ip: string | null = null): Promise<void> {
  const [found] = await db.select().from(users).where(eq(users.id, user.id));
  const { firstName, secondName, thirdName, firstSurname, secondSurname } = found!;
  const name = joinNames(user.name, firstName, secondName, thirdName, firstSurname, secondSurname);
  const problem = wordProblem(input.word, input.hint, { name, email: user.email });
  if (problem) throw new UserError(problem);
  if (password !== null) await checkLogin(db, { email: user.email, password }, ip, "La contraseña no coincide.");
  if (await verifyPassword(input.word, found!.passwordHash)) throw new UserError("La palabra secreta no puede ser igual a tu contraseña.");
  await db.update(users).set({ secretHash: await hashPassword(plain(input.word)), secretHint: input.hint }).where(eq(users.id, user.id));
}

/**
 * Whoever types an email sees its hint, since that is what a hint is for. The answer is the same for an unknown
 * email as for someone who has no secret word, and the limits keep anybody from trying long lists of emails.
 */
export async function findHint(db: Db, email: string, ip: string | null = null): Promise<string> {
  await spend(db, [...(ip ? [{ key: `pista:${ip}`, max: 10, minutes: 60 }] : []), { key: "pista", max: 200, minutes: 60 }],
    "Demasiados intentos. Espera una hora y vuelve a probar.");
  const [user] = await db.select({ hint: users.secretHint }).from(users).where(eq(users.email, email.toLowerCase()));
  if (!user?.hint) throw new UserError("No encontramos una pista para ese correo. Revisa que esté bien escrito.");
  return user.hint;
}

// Checked when there is no word to compare with, so that the answer takes as long.
let decoy: Promise<string> | undefined;

/** Closes every session, since whoever knew the old password may have one open. Returns the user's id. */
export async function resetWithSecret(db: Db, input: { email: string; word: string; password: string }, ip: string | null = null): Promise<string> {
  const email = input.email.toLowerCase();
  // A word that somebody chose can be guessed, so there are few attempts, wherever they come from.
  const ofEmail = `palabra:${email}`;
  const noted = await spend(db, [
    { key: ofEmail, max: 10, minutes: DAY },
    ...(ip ? [{ key: `${ofEmail}:${ip}`, max: 5, minutes: DAY }, { key: `palabra-desde:${ip}`, max: 15, minutes: DAY }] : []),
    { key: "palabra", max: 200, minutes: 60 },
  ], "Demasiados intentos. Vuelve a probar mañana.");
  const [user] = await db.select().from(users).where(eq(users.email, email));
  let matches: boolean;
  let passwordHash: string;
  try {
    matches = await verifyPassword(plain(input.word), user?.secretHash ?? (await (decoy ??= hashPassword("decoy"))));
    passwordHash = matches ? await hashPassword(input.password) : "";
  } catch (error) {
    decoy = undefined;
    await giveBack(db, noted);
    throw error;
  }
  if (!user?.secretHash || !matches) throw new UserError("La palabra secreta no coincide.");
  if (plain(input.password) === plain(input.word)) {
    await giveBack(db, noted);
    throw new UserError("La contraseña no puede ser igual a tu palabra secreta.");
  }
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
    await tx.delete(emailTokens).where(eq(emailTokens.userId, user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    await giveBack(tx, noted);
    await forget(tx, [ofEmail, `acceso:${email}`]);
  });
  return user.id;
}
