import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { and, count, eq, gt, lt } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import type { Db } from "./db";
import { failedLogins, sessions, users } from "./schema";

export const SESSION_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
const LOGIN_WINDOW = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 8;
const SCRYPT = { N: 2 ** 17, r: 8, p: 1 };

export type User = { id: string; name: string; email: string };

function derive(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, 32, { ...options, maxmem: 256 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key)));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, SCRYPT);
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, N, r, p, salt, key] = stored.split("$");
  if (!salt || !key) return false;
  const expected = Buffer.from(key, "base64");
  const actual = await derive(password, Buffer.from(salt, "base64"), { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(actual, expected);
}

// Checked when the email is unknown, so that the answer takes as long as for a known one.
let decoy: Promise<string> | undefined;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function registerUser(db: Db, input: { name: string; email: string; password: string }): Promise<User> {
  const [user] = await db.insert(users)
    .values({ name: input.name, email: input.email.toLowerCase(), passwordHash: await hashPassword(input.password) })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id, name: users.name, email: users.email });
  if (!user) throw new UserError("Ya hay una cuenta con ese correo. Inicia sesión.");
  return user;
}

export async function checkLogin(db: Db, input: { email: string; password: string }): Promise<User> {
  const email = input.email.toLowerCase();
  const since = new Date(Date.now() - LOGIN_WINDOW);
  const [failed] = await db.select({ n: count() }).from(failedLogins)
    .where(and(eq(failedLogins.email, email), gt(failedLogins.createdAt, since)));
  if ((failed?.n ?? 0) >= MAX_FAILED_LOGINS) throw new UserError("Demasiados intentos. Espera 15 minutos y vuelve a probar.");

  const [user] = await db.select().from(users).where(eq(users.email, email));
  const matches = await verifyPassword(input.password, user?.passwordHash ?? (await (decoy ??= hashPassword("decoy"))));
  if (!user || !matches) {
    await db.insert(failedLogins).values({ email });
    throw new UserError("El correo o la contraseña no coinciden.");
  }
  await db.delete(failedLogins).where(eq(failedLogins.email, email));
  await db.delete(failedLogins).where(lt(failedLogins.createdAt, since));
  return { id: user.id, name: user.name, email: user.email };
}

export async function createSession(db: Db, userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function findSessionUser(db: Db, token: string): Promise<User | null> {
  const [user] = await db.select({ id: users.id, name: users.name, email: users.email })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
  return user ?? null;
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}
