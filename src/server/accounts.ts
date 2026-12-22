import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import { hashToken, type User } from "./auth";
import type { Db } from "./db";
import { forget, spend } from "./limits";
import { canSendMail, sendMail } from "./mail";
import { hashPassword } from "./passwords";
import { emailTokens, sessions, users } from "./schema";

const HOUR = 60 * 60 * 1000;
const LIFETIME = { verify: 48 * HOUR, reset: HOUR };
type Purpose = keyof typeof LIFETIME;

const EXPIRED = "Este enlace ya no sirve. Pide uno nuevo.";
const TOO_MANY = "Ya enviamos varios correos. Espera una hora y vuelve a probar.";

/** Brevo's free plan sends 300 a day. */
const ALL_MAIL = { key: "correo", max: 250, minutes: 24 * 60 };
const mailTo = (email: string) => ({ key: `correo:${email}`, max: 4, minutes: 60 });

/** People confirm their email before using the application, once it can send emails. */
export const mustVerify = (user: User) => !user.verified && canSendMail();

async function createToken(db: Db, userId: string, purpose: Purpose): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.delete(emailTokens).where(lt(emailTokens.expiresAt, new Date()));
  await db.insert(emailTokens).values({ tokenHash: hashToken(token), userId, purpose, expiresAt: new Date(Date.now() + LIFETIME[purpose]) });
  return token;
}

/** The user that a link belongs to, while it works. */
export async function findToken(db: Db, token: string, purpose: Purpose): Promise<{ userId: string; email: string } | null> {
  const [found] = await db.select({ userId: users.id, email: users.email }).from(emailTokens)
    .innerJoin(users, eq(users.id, emailTokens.userId))
    .where(and(eq(emailTokens.tokenHash, hashToken(token)), eq(emailTokens.purpose, purpose), gt(emailTokens.expiresAt, new Date())));
  return found ?? null;
}

/** `next` is where to go once the email is confirmed. */
export async function sendVerification(db: Db, user: User, next = "/"): Promise<void> {
  if (!mustVerify(user)) return;
  await spend(db, [mailTo(user.email), ALL_MAIL], TOO_MANY);
  const path = `/confirmar/${await createToken(db, user.id, "verify")}`;
  await sendMail({
    to: { name: user.name, email: user.email }, subject: "Confirma tu correo",
    text: "Con este paso terminas de crear tu usuario en QUITT.", button: "Confirmar mi correo",
    path: next === "/" ? path : `${path}?next=${encodeURIComponent(next)}`,
    note: "El enlace sirve durante 48 horas. Si no creaste un usuario en QUITT, ignora este correo.",
  });
}

/**
 * Only for the user who is signed in: they know the password and got the email. Otherwise, somebody could
 * register another person's email and wait for that person to confirm it.
 */
export async function confirmEmail(db: Db, user: User, token: string): Promise<void> {
  const found = await findToken(db, token, "verify");
  if (found?.userId !== user.id) throw new UserError(EXPIRED);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, user.id));
    await tx.delete(emailTokens).where(and(eq(emailTokens.userId, user.id), eq(emailTokens.purpose, "verify")));
  });
}

/** Notes the request. The answer is the same whether or not somebody uses that email. */
export async function requestReset(db: Db, email: string, ip: string | null): Promise<() => Promise<void>> {
  const address = email.toLowerCase();
  await spend(db, [...(ip ? [{ key: `clave:${ip}`, max: 10, minutes: 60 }] : []), mailTo(address)], TOO_MANY);
  return async () => {
    const [user] = await db.select().from(users).where(eq(users.email, address));
    if (!user) return;
    await spend(db, [ALL_MAIL], TOO_MANY);
    await sendMail({
      to: { name: user.name, email: user.email }, subject: "Cambia tu contraseña",
      text: "Recibimos una solicitud para cambiar tu contraseña de QUITT.", button: "Elegir una contraseña nueva",
      path: `/restablecer/${await createToken(db, user.id, "reset")}`,
      note: "El enlace sirve durante una hora. Si no lo pediste, ignora este correo: tu contraseña sigue igual.",
    });
  };
}

/** Closes every session, since whoever knew the old password may have one open. Returns the user's id. */
export async function resetPassword(db: Db, token: string, password: string): Promise<string> {
  if (!(await findToken(db, token, "reset"))) throw new UserError(EXPIRED);
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    // Deleted first, so that the link works only once.
    const [used] = await tx.delete(emailTokens)
      .where(and(eq(emailTokens.tokenHash, hashToken(token)), eq(emailTokens.purpose, "reset"))).returning();
    if (!used) throw new UserError(EXPIRED);
    const [user] = await tx.select().from(users).where(eq(users.id, used.userId)).for("update");
    // Opening the link also proves that the email is theirs.
    await tx.update(users).set({ passwordHash, emailVerifiedAt: user!.emailVerifiedAt ?? new Date() }).where(eq(users.id, used.userId));
    await tx.delete(emailTokens).where(eq(emailTokens.userId, used.userId));
    await tx.delete(sessions).where(eq(sessions.userId, used.userId));
    await forget(tx, [`acceso:${user!.email}`]);
    return used.userId;
  });
}
