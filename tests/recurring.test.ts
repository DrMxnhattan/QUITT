import { beforeAll, describe, expect, it } from "vitest";
import { nextOccurrence } from "@/lib/dates";
import { findNotices } from "@/lib/notices";
import * as auth from "@/server/auth";
import { openLocalDb, type Db } from "@/server/db";
import * as ledgers from "@/server/ledgers";
import * as recurring from "@/server/recurring";

describe("nextOccurrence", () => {
  it("returns to the 31st after a short month", () => {
    const dates = ["2027-01-31"];
    while (dates.length < 5) dates.push(nextOccurrence("2027-01-31", "monthly", dates.at(-1)!));
    expect(dates).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
  });
  it("handles weeks, years and leap days", () => {
    expect(nextOccurrence("2026-12-28", "weekly", "2026-12-28")).toBe("2027-01-04");
    expect(nextOccurrence("2026-12-28", "yearly", "2026-12-28")).toBe("2027-12-28");
    expect(nextOccurrence("2028-02-29", "yearly", "2028-02-29")).toBe("2029-02-28");
    expect(nextOccurrence("2028-02-29", "yearly", "2031-02-28")).toBe("2032-02-29");
  });
});

describe("recurring expenses", () => {
  let db: Db;
  let manuel: auth.User;
  let otra: auth.User;
  beforeAll(async () => {
    db = await openLocalDb();
    manuel = await auth.registerUser(db, { name: "Manuel", email: "m@ejemplo.com", password: "clave-larga-1" });
    otra = await auth.registerUser(db, { name: "Otra", email: "o@ejemplo.com", password: "clave-larga-1" });
  }, 30_000);

  async function subscription(payer: "Manuel" | "Laura" = "Manuel") {
    const id = await ledgers.createLedger(db, manuel, { name: "Suscripciones", people: ["Laura", "Andrés"] });
    const read = async () => (await ledgers.getLedger(db, manuel, id))!;
    const [m, l, a] = (await read()).members.map((x) => x.id) as [string, string, string];
    const input: recurring.RecurringInput = {
      title: "Música", amount: 30_000, payerId: payer === "Manuel" ? m : l, participantIds: [m, l, a], frequency: "monthly", nextDue: "2026-12-28",
    };
    await recurring.addRecurring(db, manuel, id, input);
    const notices = async (today: string) => {
      const ledger = await read();
      return findNotices([{ ...ledger, settle: { name: ledger.name, href: "/", myBalance: ledger.balances[m]! } }], manuel.id, today).map((n) => n.text);
    };
    return { id, read, m, l, a, input, notices, itemId: (await read()).recurring[0]!.id };
  }

  it("charges once on the date, with the parts already paid", async () => {
    const { id, read, m, l, a, itemId } = await subscription();
    await recurring.setAdvance(db, manuel, id, itemId, l, "2026-12-28", true);
    await recurring.chargeDue(db, "2026-12-27");
    expect((await read()).expenses).toEqual([]);
    await Promise.all([recurring.chargeDue(db, "2026-12-28"), recurring.chargeDue(db, "2026-12-28")]);
    const ledger = await read();
    expect(ledger.expenses.map((e) => e.spentOn)).toEqual(["2026-12-28"]);
    expect(ledger.balances).toEqual({ [m]: 10_000, [l]: 0, [a]: -10_000 });
    expect(ledger.recurring[0]).toMatchObject({ nextDue: "2027-01-28", advances: [] });
    await expect(recurring.setAdvance(db, manuel, id, itemId, a, "2026-12-28", true)).rejects.toThrow("Este cobro cambió");
  });

  it("splits each charge by parts or by amounts", async () => {
    const { id, read, m, l, a, itemId, input } = await subscription();
    await recurring.updateRecurring(db, manuel, id, itemId, { ...input, mode: "parts", values: { [m]: 1, [l]: 2, [a]: 3 } });
    expect((await read()).recurring[0]).toMatchObject({ split: "parts", shares: [{ amount: 5_000, parts: 1 }, { amount: 10_000, parts: 2 }, { amount: 15_000, parts: 3 }] });
    await recurring.setAdvance(db, manuel, id, itemId, a, "2026-12-28", true);
    const byAmounts = (values: Record<string, number>) => recurring.updateRecurring(db, manuel, id, itemId, { ...input, nextDue: "2027-01-28", mode: "amounts", values });
    await recurring.chargeDue(db, "2026-12-28");
    let ledger = await read();
    expect(ledger.expenses[0]!.split).toBe("parts");
    expect(ledger.expenses[0]!.shares.find((s) => s.memberId === l)).toEqual({ memberId: l, amount: 10_000, parts: 2 });
    expect(ledger.balances).toEqual({ [m]: 10_000, [l]: -10_000, [a]: 0 });

    await expect(byAmounts({ [m]: 1_000, [l]: 2_000 })).rejects.toThrow("suman $ 3.000");
    // Whoever already paid cannot be left out with a zero.
    await recurring.setAdvance(db, manuel, id, itemId, a, "2027-01-28", true);
    await expect(byAmounts({ [m]: 28_000, [l]: 2_000, [a]: 0 })).rejects.toThrow("Desmárcalo");
    await recurring.setAdvance(db, manuel, id, itemId, a, "2027-01-28", false);
    await byAmounts({ [m]: 28_000, [l]: 2_000, [a]: 0 });
    await recurring.chargeDue(db, "2027-02-28");
    ledger = await read();
    expect(ledger.expenses.map((e) => e.split)).toEqual(["amounts", "amounts", "parts"]);
    expect(ledger.balances).toEqual({ [m]: 14_000, [l]: -14_000, [a]: 0 });
    await recurring.updateRecurring(db, manuel, id, itemId, { ...input, nextDue: "2027-03-28" });
    expect((await read()).recurring[0]).toMatchObject({ split: "equal", shares: [{ amount: 10_000 }, { amount: 10_000 }, { amount: 10_000 }] });
  });

  it("catches up on every charge missed", async () => {
    const { read, m } = await subscription();
    await recurring.chargeDue(db, "2027-03-01");
    const ledger = await read();
    expect(ledger.expenses.map((e) => e.spentOn)).toEqual(["2027-02-28", "2027-01-28", "2026-12-28"]);
    expect(ledger.balances[m]).toBe(60_000);
    expect(ledger.recurring[0]!.nextDue).toBe("2027-03-28");
  });

  it("tells each person what is missing, only when it matters", async () => {
    const mine = await subscription();
    expect(await mine.notices("2026-12-24")).toEqual([]);
    expect((await mine.notices("2026-12-25"))[0]).toContain("en 3 días, el 28 de diciembre: son $ 30.000. Falta el pago de Laura y Andrés.");
    const theirs = await subscription("Laura");
    expect(await theirs.notices("2026-12-27")).toEqual(["Música se cobra mañana. Tu parte es $ 10.000: págale a Laura."]);
    await recurring.setAdvance(db, manuel, theirs.id, theirs.itemId, theirs.m, "2026-12-28", true);
    expect(await theirs.notices("2026-12-27")).toEqual([]);
    await recurring.setAdvance(db, manuel, theirs.id, theirs.itemId, theirs.m, "2026-12-28", false);
    await recurring.chargeDue(db, "2026-12-29");
    expect(await theirs.notices("2026-12-29")).toEqual(["Música se cobró el 28 de diciembre. En Suscripciones todavía debes $ 10.000."]);
    await recurring.setReminders(db, manuel, theirs.id, theirs.itemId, false);
    expect(await theirs.notices("2026-12-29")).toEqual([]);
  });

  it("protects advances, members and strangers' ledgers", async () => {
    const { id, l, a, m, itemId, input, read } = await subscription();
    await recurring.setAdvance(db, manuel, id, itemId, l, "2026-12-28", true);
    await expect(recurring.deleteRecurring(db, manuel, id, itemId)).rejects.toThrow("Desmárcalo");
    await expect(recurring.updateRecurring(db, manuel, id, itemId, { ...input, participantIds: [m, a] })).rejects.toThrow("Desmárcalo");
    await recurring.updateRecurring(db, manuel, id, itemId, { ...input, amount: 60_000 });
    expect((await read()).recurring[0]!.advances).toEqual([{ memberId: l, amount: 10_000 }]);
    await expect(ledgers.removeMember(db, manuel, id, a)).rejects.toThrow("cobros periódicos");
    await expect(recurring.addRecurring(db, otra, id, input)).rejects.toThrow("No encontramos");
    await ledgers.deleteLedger(db, manuel, id);
    expect(await ledgers.getLedger(db, manuel, id)).toBeNull();
  });
});
