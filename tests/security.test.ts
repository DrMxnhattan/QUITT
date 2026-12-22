import { createServer } from "node:http";
import { gunzipSync } from "node:zlib";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { hasCardNumber } from "@/lib/payment-types";
import * as accounts from "@/server/accounts";
import { activityOf } from "@/server/activity";
import * as auth from "@/server/auth";
import { NOT_COPIED, TABLES, backUpIfDue, dump } from "@/server/backup";
import { openLocalDb, type Db } from "@/server/db";
import * as invites from "@/server/invites";
import * as ledgers from "@/server/ledgers";
import * as recovery from "@/server/recovery";
import { spend } from "@/server/limits";
import { attempts, backups, ledgers as ledgerTable, sessions, users } from "@/server/schema";
import { restore } from "../scripts/restore.mjs";

let db: Db;
let manuel: auth.User;
const password = "clave-larga-1";
const newUser = (name: string) => auth.registerUser(db, { name, email: `${name}@ejemplo.com`, password });

/** A server that keeps what it receives, instead of Brevo or the bucket. */
const received: { method: string; url: string; body: Buffer }[] = [];
const server = createServer(async (request, response) => {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  received.push({ method: request.method!, url: request.url!, body: Buffer.concat(parts) });
  response.writeHead(request.method === "DELETE" ? 204 : 200).end();
});
let address = "";

beforeAll(async () => {
  db = await openLocalDb();
  manuel = await newUser("manuel");
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  address = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}, 30_000);
afterAll(() => { server.close(); });
afterEach(() => { vi.unstubAllEnvs(); received.length = 0; });

describe("limits", () => {
  it("does not let attempts that arrive together pass", async () => {
    const results = await Promise.allSettled(Array.from({ length: 9 }, () => spend(db, [{ key: "x", max: 3, minutes: 5 }], "Basta")));
    expect(results.filter((r) => r.status === "fulfilled").length).toBeLessThanOrEqual(3);
    await db.update(attempts).set({ createdAt: new Date(Date.now() - 6 * 60_000) });
    await spend(db, [{ key: "x", max: 3, minutes: 5 }], "Basta");
  });

  it("blocks whoever guesses, not the owner somewhere else", async () => {
    await newUser("ana");
    const enter = (ip: string, value = password) => auth.checkLogin(db, { email: "ana@ejemplo.com", password: value }, ip);
    for (let i = 0; i < 8; i++) await expect(enter("1.1.1.1", "no")).rejects.toThrow("no coinciden");
    await expect(enter("1.1.1.1")).rejects.toThrow("Demasiados intentos");
    expect((await enter("2.2.2.2")).name).toBe("ana");
  }, 30_000);

  it("limits how many users one place creates", async () => {
    const create = (i: number) => auth.registerUser(db, { name: "x", email: `x${i}@ejemplo.com`, password }, "3.3.3.3");
    for (let i = 0; i < 10; i++) await create(i);
    await expect(create(10)).rejects.toThrow("muchos usuarios");
  }, 30_000);

  it("signs in with a password kept with the old settings, and keeps it again with the new ones", async () => {
    const { randomBytes, scryptSync } = await import("node:crypto");
    const old = await newUser("vieja");
    const salt = randomBytes(16);
    const key = scryptSync(password, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 });
    await db.update(users).set({ passwordHash: ["scrypt", 2 ** 17, 8, 1, salt.toString("base64"), key.toString("base64")].join("$") }).where(sql`id = ${old.id}`);
    for (let i = 0; i < 2; i++) await auth.checkLogin(db, { email: "vieja@ejemplo.com", password });
    const [row] = await db.select().from(users).where(sql`id = ${old.id}`);
    expect(row!.passwordHash).toMatch(/^scrypt\$32768\$8\$3\$/);
  });
});

describe("email", () => {
  const withMail = () => {
    vi.stubEnv("BREVO_API_KEY", "k");
    vi.stubEnv("EMAIL_FROM", "quitt@ejemplo.com");
    vi.stubEnv("APP_URL", "https://quitt.ejemplo");
    vi.stubEnv("EMAIL_API_URL", address);
  };
  const linkIn = (kind: string) => new RegExp(`https://quitt\\.ejemplo/${kind}/([\\w-]{43})`).exec(JSON.parse(received.at(-1)!.body.toString()).textContent)![1]!;

  it("asks for a confirmation only when it can send emails", async () => {
    const user = await newUser("eva");
    expect(accounts.mustVerify(user)).toBe(false);
    withMail();
    expect(accounts.mustVerify(user)).toBe(true);
    await accounts.sendVerification(db, user);
    const token = linkIn("confirmar");
    await expect(accounts.confirmEmail(db, manuel, token)).rejects.toThrow("ya no sirve");
    await accounts.confirmEmail(db, user, token);
    await expect(accounts.confirmEmail(db, user, token)).rejects.toThrow("ya no sirve");
    expect(accounts.mustVerify(await auth.checkLogin(db, { email: user.email, password }))).toBe(false);
  });

  it("changes a password once, and closes the open sessions", async () => {
    withMail();
    const user = await newUser("ines");
    const { token: session } = await auth.createSession(db, user.id);
    await (await accounts.requestReset(db, "INES@ejemplo.com", null))();
    const token = linkIn("restablecer");
    expect(await accounts.resetPassword(db, token, "otra-clave-2")).toBe(user.id);
    await expect(accounts.resetPassword(db, token, "otra-clave-3")).rejects.toThrow("ya no sirve");
    expect(await auth.findSessionUser(db, session)).toBeNull();
    await expect(auth.checkLogin(db, { email: user.email, password })).rejects.toThrow("no coinciden");
    expect((await auth.checkLogin(db, { email: user.email, password: "otra-clave-2" })).verified).toBe(true);
  }, 30_000);

  it("says nothing about unknown emails, and does not flood an address", async () => {
    withMail();
    for (let i = 0; i < 4; i++) await (await accounts.requestReset(db, "nadie@ejemplo.com", null))();
    expect(received).toEqual([]);
    await expect(accounts.requestReset(db, "nadie@ejemplo.com", null)).rejects.toThrow("varios correos");
  });
});

describe("secret word", () => {
  const secret = { word: "Canción del Río", hint: "La que cantaba mi tía" };
  const reset = (email: string, word: string, ip: string | null = null, next = "otra-clave-2") =>
    recovery.resetWithSecret(db, { email, word, password: next }, ip);

  it("changes the password, however it is typed, and closes the open sessions", async () => {
    const user = await newUser("olga");
    await expect(recovery.findHint(db, user.email)).rejects.toThrow("No encontramos una pista");
    await expect(recovery.findHint(db, "nadie@ejemplo.com")).rejects.toThrow("No encontramos una pista");
    await expect(reset(user.email, "decoy")).rejects.toThrow("no coincide");
    await recovery.setSecret(db, user, secret, null);
    expect(await recovery.findHint(db, "OLGA@ejemplo.com")).toBe(secret.hint);
    const { token } = await auth.createSession(db, user.id);
    expect((await auth.findSessionUser(db, token))?.secretHint).toBe(secret.hint);
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row!.secretHash).toMatch(/^scrypt/);
    await expect(reset(user.email, "otra cosa")).rejects.toThrow("no coincide");
    await expect(reset(user.email, secret.word, null, "cancion-del-rio")).rejects.toThrow("no puede ser igual");
    await reset(user.email, "  cancion DEL rio");
    expect(await auth.findSessionUser(db, token)).toBeNull();
    await auth.checkLogin(db, { email: user.email, password: "otra-clave-2" });
  });

  it("refuses easy words, hints that tell the word, and a wrong password", async () => {
    const user = await newUser("pablo-perez");
    const save = (word: string, hint = "Una pista", typed: string | null = null) => recovery.setSecret(db, user, { word, hint }, typed);
    await expect(save("a b c")).rejects.toThrow("al menos 6");
    await expect(save("aaaaaaa")).rejects.toThrow("adivinar");
    await expect(save("Firulais", "Se llama fírulaís")).rejects.toThrow("no puede contener");
    await expect(save("pablo perez")).rejects.toThrow("tu nombre");
    await expect(save(password)).rejects.toThrow("igual a tu contraseña");
    await expect(save("Firulais", "Mi perro", "equivocada")).rejects.toThrow("La contraseña no coincide.");
    await save("Firulais", "Mi perro", password);
  });

  it("allows few guesses, and keeps blocking from other places", async () => {
    const user = await newUser("rita");
    await recovery.setSecret(db, user, secret, null);
    const guess = (ip: string) => reset(user.email, "adivinanza", ip);
    for (let i = 0; i < 5; i++) await expect(guess("1.1.1.1")).rejects.toThrow("no coincide");
    await expect(guess("1.1.1.1")).rejects.toThrow("Demasiados intentos");
    for (let i = 0; i < 5; i++) await expect(guess("2.2.2.2")).rejects.toThrow("no coincide");
    await expect(reset(user.email, secret.word, "3.3.3.3")).rejects.toThrow("Demasiados intentos");
    await auth.checkLogin(db, { email: user.email, password });
  }, 20_000);

  it("knows when the password was just typed", async () => {
    const { token } = await auth.createSession(db, manuel.id);
    expect(await auth.isRecentSession(db, token)).toBe(true);
    await db.update(sessions).set({ expiresAt: sql`${sessions.expiresAt} - interval '11 minutes'` });
    expect(await auth.isRecentSession(db, token)).toBe(false);
  });
});

describe("ledgers", () => {
  it("refuses an expired link, and lets a participant make another", async () => {
    const id = await ledgers.createLedger(db, manuel, { name: "Casa", people: ["Leo"] });
    const read = async () => (await ledgers.getLedger(db, manuel, id))!;
    const code = (await read()).inviteCode!;
    const leo = await newUser("leo");
    await db.update(ledgerTable).set({ inviteExpiresAt: new Date(Date.now() - 1000) });
    expect((await read()).inviteCode).toBeNull();
    expect(await invites.findInvite(db, code, null)).toBeNull();
    await expect(invites.acceptInvite(db, leo, code, { name: "Leo 2" })).rejects.toThrow("ya no sirve");
    await expect(invites.replaceExpiredInvite(db, leo, id)).rejects.toThrow("No encontramos");
    await invites.replaceExpiredInvite(db, manuel, id);
    const fresh = (await read()).inviteCode!;
    expect(fresh).not.toBe(code);
    await invites.acceptInvite(db, leo, fresh, { memberId: (await read()).members[1]!.id });
    expect((await activityOf(db, id)).map((a) => `${a.actor} ${a.summary}`)).toContain("leo entró con el enlace de invitación como Leo");
  });

  it("writes down who adds, changes and deletes an expense", async () => {
    const id = await ledgers.createLedger(db, manuel, { name: "Casa", people: ["Leo"] });
    const [m, l] = (await ledgers.getLedger(db, manuel, id))!.members.map((x) => x.id) as [string, string];
    const input = { title: "Cena", amount: 90_000, payerId: m, participantIds: [m, l], spentOn: "2026-12-22" };
    await ledgers.addExpense(db, manuel, id, input);
    const expenseId = (await ledgers.getLedger(db, manuel, id))!.expenses[0]!.id;
    await ledgers.updateExpense(db, manuel, id, expenseId, input);
    await ledgers.updateExpense(db, manuel, id, expenseId, { ...input, amount: 100_000, payerId: l });
    await ledgers.deleteExpense(db, manuel, id, expenseId);
    expect((await activityOf(db, id)).map((a) => a.summary)).toEqual([
      "eliminó el gasto «Cena» de $ 100.000, que pagó Leo el 22 de dic de 2026 para manuel y Leo",
      "cambió el gasto «Cena»: el valor pasó de $ 90.000 a $ 100.000; quien paga pasó de manuel a Leo",
      "agregó el gasto «Cena» de $ 90.000, que pagó manuel el 22 de dic de 2026 para manuel y Leo",
      "creó la cuenta",
    ]);
  });
});

it("recognizes card numbers, and not phones or bank accounts", () => {
  for (const card of ["4111 1111 1111 1111", "tarjeta 5555-5555-5555-4444", "378282246310005"]) expect(hasCardNumber(card)).toBe(true);
  for (const other of ["300 123 4567", "Bancolombia ahorros 031-123456-78", "4111 1111 1111 1112", "@manuel"]) expect(hasCardNumber(other)).toBe(false);
});

describe("backups", () => {
  const copy = async (from: Db) => { let text = ""; await dump(from, async (lines) => { text += lines; }); return text; };

  it("covers every table", async () => {
    const { rows } = (await db.execute(sql`select table_name as name from information_schema.tables where table_schema = 'public'`)) as unknown as { rows: { name: string }[] };
    expect(rows.map((r) => r.name).sort()).toEqual([...TABLES, ...NOT_COPIED].sort());
  });

  it("goes to the bucket once a day and can be put back whole", async () => {
    expect(await backUpIfDue(db)).toBe(false);
    for (const [name, value] of Object.entries({ BUCKET: "copias", ENDPOINT: address, ACCESS_KEY_ID: "a", SECRET_ACCESS_KEY: "b", PATH_STYLE: "1" })) vi.stubEnv(`BACKUP_${name}`, value);
    const id = await ledgers.createLedger(db, manuel, { name: "Con ñ y \"comillas\"\ny salto", people: ["Leo"] });
    const [m] = (await ledgers.getLedger(db, manuel, id))!.members;
    const data = crypto.getRandomValues(new Uint8Array(5000));
    await ledgers.addExpense(db, manuel, id, { title: "Tab\t", amount: 7, payerId: m!.id, participantIds: [m!.id], spentOn: "2026-12-22" }, { name: "a.pdf", type: "application/pdf", data });

    await db.insert(backups).values({ key: "vieja", createdAt: new Date(Date.now() - 31 * 24 * 60 * 60_000) });
    expect(await backUpIfDue(db)).toBe(true);
    expect(await backUpIfDue(db)).toBe(false);
    expect(received.map((r) => `${r.method} ${r.url}`)).toEqual([expect.stringMatching(/^PUT \/copias\/quitt-2.*\.gz$/), "DELETE /copias/vieja"]);

    const text = gunzipSync(received[0]!.body).toString();
    const other = await openLocalDb();
    const query = (statement: string, values: unknown[]) => (other as unknown as { $client: { query: (s: string, v: unknown[]) => Promise<unknown> } }).$client.query(statement, values);
    expect(await restore(query, text.split("\n"))).toBeGreaterThan(20);
    expect((await copy(other)).split("\n").sort()).toEqual((await copy(db)).split("\n").sort());
    await expect(restore(query, text.split("\n"))).rejects.toThrow("ya tiene usuarios");
    expect(await ledgers.getLedger(other, manuel, id)).toEqual(await ledgers.getLedger(db, manuel, id));
  }, 30_000);
});
