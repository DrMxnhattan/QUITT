import "server-only";
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { UserError } from "@/lib/errors";

// 32 MB each time. With more memory, a few people signing in at once could fill a small server.
const SCRYPT = { N: 2 ** 15, r: 8, p: 3 };
const AT_ONCE = 2;
const MAX_WAITING = 20;

let running = 0;
const waiting: (() => void)[] = [];

/** Runs a few at a time and refuses the rest, so that a flood of attempts cannot use up the server's memory. */
async function inTurn<T>(run: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) {
    if (waiting.length >= MAX_WAITING) throw new UserError("Hay mucha gente entrando en este momento. Vuelve a intentarlo en un minuto.");
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else running++;
  try {
    return await run();
  } finally {
    // The next in line takes this one's place.
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

function derive(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return inTurn(() => new Promise((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, 32, { ...options, maxmem: 256 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key))));
}

const prefix = ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p].join("$") + "$";

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, SCRYPT);
  return prefix + [salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, N, r, p, salt, key] = stored.split("$");
  if (!salt || !key) return false;
  const expected = Buffer.from(key, "base64");
  const actual = await derive(password, Buffer.from(salt, "base64"), { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(actual, expected);
}

/** Made with other settings, so it should be made again the next time the password is known. */
export const isOutdated = (stored: string) => !stored.startsWith(prefix);
