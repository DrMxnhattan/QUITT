import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import type { PersonColumns } from "@/lib/person";
import type { Db } from "./db";
import { forget, giveBack, spend } from "./limits";
import { hashPassword, isOutdated, verifyPassword } from "./passwords";
import { sessions, users } from "./schema";

export const SESSION_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

export type User = { id: string; name: string; email: string; verified: boolean; /** Of their secret word, or null without one. */ secretHint: string | null; /** Whether they gave their full name, birth date and origin. */ hasPerson: boolean };

const toUser = ({ id, name, email, emailVerifiedAt, secretHint, firstName }: Pick<typeof users.$inferSelect, "id" | "name" | "email" | "emailVerifiedAt" | "secretHint" | "firstName">): User =>
  ({ id, name, email, verified: emailVerifiedAt !== null, secretHint, hasPerson: firstName !== null });

// Checked when the email is unknown, so that the answer takes as long as for a known one.
let decoy: Promise<string> | undefined;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** `ip` is where the request comes from, when that is known. */
export async function registerUser(db: Db, { email, password, ...person }: { email: string; password: string } & (PersonColumns | { name: string }), ip: string | null = null): Promise<User> {
  await spend(db, [
    ...(ip ? [{ key: `registro:${ip}`, max: 10, minutes: 60 }] : []),
    { key: "registro", max: 100, minutes: 60 },
  ], "Se están creando muchos usuarios. Vuelve a intentarlo en una hora.");
  const [user] = await db.insert(users)
    .values({ ...person, email: email.toLowerCase(), passwordHash: await hashPassword(password) })
    .onConflictDoNothing({ target: users.email })
    .returning();
  if (!user) throw new UserError("Ya hay una cuenta con ese correo. Inicia sesión.");
  return toUser(user);
}

/** Failures of one email from one place, so that nobody can lock somebody else out from their own computer. */
const loginKeys = (email: string, ip: string | null) => ({ here: `acceso:${email}:${ip}`, anywhere: `acceso:${email}` });

export async function checkLogin(db: Db, input: { email: string; password: string }, ip: string | null = null, wrong = "El correo o la contraseña no coinciden."): Promise<User> {
  const email = input.email.toLowerCase();
  const { here, anywhere } = loginKeys(email, ip);
  const noted = await spend(db, [
    { key: here, max: 8, minutes: 15 },
    { key: anywhere, max: 40, minutes: 15 },
    ...(ip ? [{ key: `acceso-desde:${ip}`, max: 40, minutes: 15 }] : []),
  ], "Demasiados intentos. Espera 15 minutos y vuelve a probar.");

  const [user] = await db.select().from(users).where(eq(users.email, email));
  let matches: boolean;
  try {
    matches = await verifyPassword(input.password, user?.passwordHash ?? (await (decoy ??= hashPassword("decoy"))));
  } catch (error) {
    decoy = undefined;
    await giveBack(db, noted);
    throw error;
  }
  if (!user || !matches) throw new UserError(wrong);
  await giveBack(db, noted);
  await forget(db, [here]);
  if (isOutdated(user.passwordHash)) {
    await db.update(users).set({ passwordHash: await hashPassword(input.password) }).where(and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)));
  }
  return toUser(user);
}

export async function createSession(db: Db, userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function findSessionUser(db: Db, token: string): Promise<User | null> {
  const [user] = await db.select({ id: users.id, name: users.name, email: users.email, emailVerifiedAt: users.emailVerifiedAt, secretHint: users.secretHint, firstName: users.firstName })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
  return user ? toUser(user) : null;
}

/** Whether the password was typed in the last minutes to open this session. */
export async function isRecentSession(db: Db, token: string): Promise<boolean> {
  const [session] = await db.select({ expiresAt: sessions.expiresAt }).from(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  return !!session && session.expiresAt.getTime() - SESSION_DAYS * DAY > Date.now() - 10 * 60 * 1000;
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}
