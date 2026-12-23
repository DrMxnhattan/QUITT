import { beforeAll, describe, expect, it } from "vitest";
import * as auth from "@/server/auth";
import { openLocalDb, type Db } from "@/server/db";
import * as ledgers from "@/server/ledgers";
import { personColumns } from "@/lib/person";
import { personOf, savePerson } from "@/server/person";
import { setSecret } from "@/server/recovery";

let db: Db;
let owner: auth.User;
let stranger: auth.User;

beforeAll(async () => {
  db = await openLocalDb();
  owner = await auth.registerUser(db, { name: "Manuel", email: "Duena@Ejemplo.com", password: "clave-larga-1" });
  stranger = await auth.registerUser(db, { name: "Otra", email: "otra@ejemplo.com", password: "clave-larga-2" });
}, 30_000);

async function newLedger(people = ["Laura", "Andrés"]) {
  const id = await ledgers.createLedger(db, owner, { name: "Comidas", people });
  const ledger = (await ledgers.getLedger(db, owner, id))!;
  return { id, ids: ledger.members.map((m) => m.id) as [string, string, string] };
}
const read = async (id: string) => (await ledgers.getLedger(db, owner, id))!;

describe("auth", () => {
  it("signs in whatever the case of the email, and refuses a wrong password", async () => {
    expect((await auth.checkLogin(db, { email: "DUENA@ejemplo.com", password: "clave-larga-1" })).id).toBe(owner.id);
    await expect(auth.checkLogin(db, { email: "duena@ejemplo.com", password: "no" })).rejects.toThrow("no coinciden");
  });
  it("refuses a repeated email", async () => {
    await expect(auth.registerUser(db, { name: "X", email: "duena@ejemplo.com", password: "clave-larga-3" })).rejects.toThrow("Ya hay una cuenta");
  });
  it("blocks after too many failures, even with the right password", async () => {
    await auth.registerUser(db, { name: "Y", email: "y@ejemplo.com", password: "clave-larga-4" });
    for (let i = 0; i < 8; i++) await expect(auth.checkLogin(db, { email: "y@ejemplo.com", password: "no" })).rejects.toThrow("no coinciden");
    await expect(auth.checkLogin(db, { email: "y@ejemplo.com", password: "clave-larga-4" })).rejects.toThrow("Demasiados intentos");
  }, 30_000);
  it("ends a session", async () => {
    const { token } = await auth.createSession(db, owner.id);
    expect((await auth.findSessionUser(db, token))?.id).toBe(owner.id);
    await auth.deleteSession(db, token);
    expect(await auth.findSessionUser(db, token)).toBeNull();
  });
});

describe("person", () => {
  const input = { names: "ANA MARÍA", surnames: "DE LA CRUZ ROJAS", birthDate: "1990-05-10", country: "CO", city: "Cali" };
  it("keeps what somebody writes when registering, out of the user that the rest of the application gets", async () => {
    const ana = await auth.registerUser(db, { ...personColumns(input), email: "ana@ejemplo.com", password: "clave-larga-5" });
    expect(ana).toEqual({ id: ana.id, name: "ANA DE LA CRUZ", email: "ana@ejemplo.com", verified: false, secretHint: null, hasPerson: true });
    expect(await personOf(db, ana)).toEqual(input);
    await expect(setSecret(db, ana, { word: "maría de la cruz", hint: "x" }, null)).rejects.toThrow("No uses tu nombre");
  });
  it("lets whoever registered before sign in and fill it in, without touching their ledgers", async () => {
    const old = await auth.registerUser(db, { name: "Anita", email: "anita@ejemplo.com", password: "clave-larga-6" });
    const id = await ledgers.createLedger(db, old, { name: "Casa", people: [] });
    expect(old.hasPerson).toBe(false);
    expect(await personOf(db, old)).toBeNull();
    await savePerson(db, old, personColumns(input));
    const now = await auth.checkLogin(db, { email: "anita@ejemplo.com", password: "clave-larga-6" });
    expect(now).toMatchObject({ id: old.id, name: "ANA DE LA CRUZ", hasPerson: true });
    expect((await ledgers.getLedger(db, now, id))!.members.map((m) => m.name)).toEqual(["Anita"]);
  });
}, 30_000);

describe("ledgers", () => {
  it("puts the owner first, linked to their user, and drops repeated names", async () => {
    const { id } = await newLedger(["Laura", "laura", "MANUEL"]);
    const ledger = await read(id);
    expect(ledger.members.map((m) => m.name)).toEqual(["Manuel", "Laura"]);
    expect(ledger.members[0]!.userId).toBe(owner.id);
  });

  it("hides a ledger from strangers and refuses their changes", async () => {
    const { id, ids } = await newLedger();
    const expense = { title: "Cena", amount: 10, payerId: ids[0], participantIds: [ids[0]], spentOn: "2026-12-22" };
    expect(await ledgers.getLedger(db, stranger, id)).toBeNull();
    expect((await ledgers.listLedgers(db, stranger)).length).toBe(0);
    await expect(ledgers.addExpense(db, stranger, id, expense)).rejects.toThrow("No encontramos");
    await expect(ledgers.addMember(db, stranger, id, "Yo")).rejects.toThrow("No encontramos");
    await expect(ledgers.deleteLedger(db, stranger, id)).rejects.toThrow("No encontramos");
    expect((await read(id)).members.length).toBe(3);
  });

  it("refuses people from another ledger", async () => {
    const a = await newLedger();
    const b = await newLedger();
    await expect(ledgers.addExpense(db, owner, a.id, { title: "Cena", amount: 10, payerId: b.ids[0], participantIds: [a.ids[0]], spentOn: "2026-12-22" }))
      .rejects.toThrow("no está en el quitt");
  });

  it("splits by parts and by amounts, and remembers how", async () => {
    const { id, ids: [m, l, a] } = await newLedger();
    const base = { title: "Cena", payerId: m, spentOn: "2026-12-22", amount: 90_000, participantIds: [m, l, a] };
    await ledgers.addExpense(db, owner, id, { ...base, mode: "parts", values: { [m]: 1, [l]: 2, [a]: 3 } });
    let ledger = await read(id);
    const expenseId = ledger.expenses[0]!.id;
    expect(ledger.balances).toEqual({ [m]: 75_000, [l]: -30_000, [a]: -45_000 });
    expect(ledger.expenses[0]!.split).toBe("parts");
    expect(ledger.expenses[0]!.shares.find((s) => s.memberId === a)).toEqual({ memberId: a, amount: 45_000, parts: 3 });
    await ledgers.updateExpense(db, owner, id, expenseId, { ...base, mode: "amounts", values: { [m]: 10_000, [l]: 80_000, [a]: 0 } });
    ledger = await read(id);
    expect(ledger.balances).toEqual({ [m]: 80_000, [l]: -80_000, [a]: 0 });
    expect(ledger.expenses[0]!.split).toBe("amounts");
    await expect(ledgers.updateExpense(db, owner, id, expenseId, { ...base, mode: "amounts", values: { [m]: 1 } })).rejects.toThrow("suman $ 1");
    await ledgers.updateExpense(db, owner, id, expenseId, base);
    ledger = await read(id);
    expect(ledger.expenses[0]!.split).toBe("equal");
    expect(ledger.balances).toEqual({ [m]: 60_000, [l]: -30_000, [a]: -30_000 });
  });

  it("adds, edits, settles, undoes and deletes", async () => {
    const { id, ids: [m, l, a] } = await newLedger();
    const base = { title: "Cena", payerId: m, spentOn: "2026-12-22" };
    await ledgers.addExpense(db, owner, id, { ...base, amount: 90_000, participantIds: [m, l, a] });
    let ledger = await read(id);
    expect(ledger.balances).toEqual({ [m]: 60_000, [l]: -30_000, [a]: -30_000 });

    await ledgers.updateExpense(db, owner, id, ledger.expenses[0]!.id, { ...base, amount: 100_000, participantIds: [l, m] });
    ledger = await read(id);
    expect(ledger.plan).toEqual([{ from: l, to: m, amount: 50_000 }]);

    await ledgers.markPaid(db, owner, id, ledger.plan[0]!);
    await expect(ledgers.markPaid(db, owner, id, ledger.plan[0]!)).rejects.toThrow("Los saldos cambiaron");
    ledger = await read(id);
    expect(ledger.plan).toEqual([]);

    await expect(ledgers.removeMember(db, owner, id, l)).rejects.toThrow("ya tiene gastos");
    await ledgers.removeMember(db, owner, id, a);
    await ledgers.undoPayment(db, owner, id, ledger.payments[0]!.id);
    await ledgers.deleteExpense(db, owner, id, ledger.expenses[0]!.id);
    ledger = await read(id);
    expect(ledger).toMatchObject({ expenses: [], payments: [], plan: [] });
    await ledgers.deleteLedger(db, owner, id);
    expect(await ledgers.getLedger(db, owner, id)).toBeNull();
  });

  it("records one payment when two arrive together", async () => {
    const { id, ids: [m, l] } = await newLedger();
    await ledgers.addExpense(db, owner, id, { title: "Taxi", amount: 20_000, payerId: m, participantIds: [m, l], spentOn: "2026-12-22" });
    const [transfer] = (await read(id)).plan;
    const results = await Promise.allSettled([ledgers.markPaid(db, owner, id, transfer!), ledgers.markPaid(db, owner, id, transfer!)]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    expect((await read(id)).payments.length).toBe(1);
  });

  it("deletes a ledger that has expenses and payments", async () => {
    const { id, ids: [m, l] } = await newLedger();
    await ledgers.addExpense(db, owner, id, { title: "Taxi", amount: 20_000, payerId: m, participantIds: [m, l], spentOn: "2026-12-22" });
    await ledgers.markPaid(db, owner, id, (await read(id)).plan[0]!);
    await ledgers.deleteLedger(db, owner, id);
    expect(await ledgers.getLedger(db, owner, id)).toBeNull();
  });
});
