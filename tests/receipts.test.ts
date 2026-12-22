import { beforeAll, describe, expect, it } from "vitest";
import { MAX_RECEIPT_BYTES } from "@/lib/receipts";
import * as auth from "@/server/auth";
import { openLocalDb, type Db } from "@/server/db";
import * as ledgers from "@/server/ledgers";
import { getReceipt, readReceipt } from "@/server/receipts";

const pdf = (size = 20) => { const bytes = new Uint8Array(size); bytes.set(new TextEncoder().encode("%PDF-1.7")); return bytes; };

describe("readReceipt", () => {
  it("accepts exactly 3 MB and refuses one byte more", async () => {
    expect((await readReceipt(new File([pdf(MAX_RECEIPT_BYTES)], "a.pdf"))).data.length).toBe(MAX_RECEIPT_BYTES);
    await expect(readReceipt(new File([pdf(MAX_RECEIPT_BYTES + 1)], "a.pdf"))).rejects.toThrow("más de 3 MB");
  });
  it("goes by the contents, not by the name", async () => {
    await expect(readReceipt(new File(["<script>alert(1)</script>"], "foto.png", { type: "image/png" }))).rejects.toThrow("Usa una foto");
    expect((await readReceipt(new File([pdf()], "foto.png", { type: "image/png" }))).type).toBe("application/pdf");
  });
});

describe("saved receipts", () => {
  let db: Db;
  let owner: auth.User;
  let stranger: auth.User;
  beforeAll(async () => {
    db = await openLocalDb();
    owner = await auth.registerUser(db, { name: "Manuel", email: "m@ejemplo.com", password: "clave-larga-1" });
    stranger = await auth.registerUser(db, { name: "Otra", email: "o@ejemplo.com", password: "clave-larga-1" });
  }, 30_000);

  it("keeps, replaces, hides from strangers and removes", async () => {
    const id = await ledgers.createLedger(db, owner, { name: "Comidas", people: [] });
    const read = async () => (await ledgers.getLedger(db, owner, id))!;
    const me = (await read()).members[0]!.id;
    const input = { title: "Cena", amount: 10, payerId: me, participantIds: [me], spentOn: "2026-12-22" };
    await ledgers.addExpense(db, owner, id, input, { name: "a.pdf", type: "application/pdf", data: pdf() });
    const expense = (await read()).expenses[0]!;
    expect(expense.receipt).toBe("a.pdf");
    expect(new Uint8Array((await getReceipt(db, owner, expense.id))!.data)).toEqual(pdf());
    expect(await getReceipt(db, stranger, expense.id)).toBeNull();

    await ledgers.updateExpense(db, owner, id, expense.id, input);
    expect((await read()).expenses[0]!.receipt).toBe("a.pdf");
    await ledgers.updateExpense(db, owner, id, expense.id, input, { name: "b.pdf", type: "application/pdf", data: pdf(30) });
    expect((await getReceipt(db, owner, expense.id))!.data.length).toBe(30);
    await ledgers.updateExpense(db, owner, id, expense.id, input, null);
    expect(await getReceipt(db, owner, expense.id)).toBeNull();
    await ledgers.updateExpense(db, owner, id, expense.id, input, { name: "c.pdf", type: "application/pdf", data: pdf() });
    await ledgers.deleteExpense(db, owner, id, expense.id);
    expect((await read()).expenses).toEqual([]);
  });
});
