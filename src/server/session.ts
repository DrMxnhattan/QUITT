import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { mustVerify } from "./accounts";
import { createSession, deleteSession, findSessionUser, isRecentSession, type User } from "./auth";
import { getDb } from "./db";

const COOKIE = "session";

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? findSessionUser(await getDb(), token) : null;
});

export async function requireUser(): Promise<User> {
  const user = (await currentUser()) ?? redirect("/entrar");
  if (mustVerify(user)) redirect("/verificar");
  return user;
}

export async function justSignedIn(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  return !!token && isRecentSession(await getDb(), token);
}

/** Railway's proxy says where a request comes from. Nobody says so on a person's own computer. */
export async function clientIp(): Promise<string | null> {
  return (await headers()).get("x-real-ip")?.slice(0, 60) ?? null;
}

export async function startSession(userId: string): Promise<void> {
  const { token, expiresAt } = await createSession(await getDb(), userId);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", expires: expiresAt,
    // Browsers accept secure cookies on localhost over http, but Safari does not.
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await deleteSession(await getDb(), token);
  jar.delete(COOKIE);
}
