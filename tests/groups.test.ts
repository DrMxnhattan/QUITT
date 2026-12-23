import { beforeAll, describe, expect, it } from "vitest";
import * as auth from "@/server/auth";
import { openLocalDb, type Db } from "@/server/db";
import * as groups from "@/server/groups";
import * as invites from "@/server/invites";
import * as ledgers from "@/server/ledgers";
import * as methods from "@/server/payment-methods";

let db: Db;
let manuel: auth.User;
let laura: auth.User;
let otra: auth.User;

beforeAll(async () => {
  db = await openLocalDb();
  const user = (name: string) => auth.registerUser(db, { name, email: `${name}@ejemplo.com`, password: "clave-larga-1" });
  [manuel, laura, otra] = [await user("Manuel"), await user("Laura"), await user("Otra")];
}, 30_000);

const ledger = async (id: string, as = manuel) => (await ledgers.getLedger(db, as, id))!;
const group = async (id: string, as = manuel) => (await groups.getGroup(db, as, id))!;
const memberId = async (id: string, name: string) => (await ledger(id)).members.find((m) => m.name === name)!.id;

async function spend(ledgerId: string, payer: string, amount: number, who: string[]) {
  await ledgers.addExpense(db, manuel, ledgerId, {
    title: "Gasto", amount, spentOn: "2026-12-22", payerId: await memberId(ledgerId, payer),
    participantIds: await Promise.all(who.map((name) => memberId(ledgerId, name))),
  });
}

/** Two ledgers of one trip: Manuel owes 30.000 in the first and is owed 50.000 in the second. */
async function trip() {
  const id = await groups.createGroup(db, manuel, "Viaje");
  const a = await ledgers.createLedger(db, manuel, { name: "Hotel", people: ["Laura", "Andrés"], groupId: id });
  const b = await ledgers.createLedger(db, manuel, { name: "Comidas", people: ["laura"], groupId: id });
  await spend(a, "Laura", 90_000, ["Manuel", "Laura", "Andrés"]);
  await spend(b, "Manuel", 100_000, ["Manuel", "laura"]);
  return { id, a, b };
}

describe("groups", () => {
  it("adds up each person's balances across ledgers", async () => {
    const { id } = await trip();
    const g = await group(id);
    expect(g.people.map((p) => p.name)).toEqual(["Manuel", "Laura", "Andrés"]);
    expect(Object.values(g.balances)).toEqual([20_000, 10_000, -30_000]);
    expect(g.plan.length).toBe(2);
  });

  it("settles every ledger with the group, and reopens it", async () => {
    const { id, a, b } = await trip();
    await groups.markGroupPaid(db, manuel, id, (await group(id)).plan[0]!);
    await expect(ledgers.markPaid(db, manuel, a, (await ledger(a)).plan[0]!)).rejects.toThrow("desde el grupo");
    await expect(ledgers.moveLedger(db, manuel, a, null)).rejects.toThrow("Deshazlos primero");
    await expect(groups.deleteGroup(db, manuel, id)).rejects.toThrow("pagos a medias");
    const last = (await group(id)).plan;
    expect(last.length).toBe(1);
    await groups.markGroupPaid(db, manuel, id, last[0]!);
    await expect(groups.markGroupPaid(db, manuel, id, last[0]!)).rejects.toThrow("Los saldos cambiaron");

    let g = await group(id);
    expect(g).toMatchObject({ plan: [], payments: [] });
    expect(g.settlements[0]!.payments.length).toBe(2);
    expect((await ledger(a)).plan).toEqual([]);
    expect((await ledger(b)).plan).toEqual([]);
    await expect(ledgers.deleteLedger(db, manuel, a)).rejects.toThrow("Deshazlos primero");
    await expect(ledgers.removeMember(db, manuel, a, await memberId(a, "Andrés"))).rejects.toThrow("ya tiene gastos");

    // A new expense opens only what is new.
    await spend(b, "laura", 10_000, ["Manuel"]);
    g = await group(id);
    expect(g.plan).toMatchObject([{ amount: 10_000 }]);
    await groups.markGroupPaid(db, manuel, id, g.plan[0]!);

    const first = (await group(id)).settlements.at(-1)!;
    await groups.reopenGroup(db, manuel, id, first.id);
    g = await group(id);
    expect(g.plan).toEqual([]);
    expect(g.payments.length).toBe(2);
    for (const payment of g.payments) await groups.undoGroupPayment(db, manuel, id, payment.id);
    expect(Object.values((await group(id)).balances)).toEqual([20_000, 10_000, -30_000]);
  });

  it("closes ledgers that cancel each other out", async () => {
    const id = await groups.createGroup(db, manuel, "Cruce");
    const a = await ledgers.createLedger(db, manuel, { name: "A", people: ["Laura"], groupId: id });
    const b = await ledgers.createLedger(db, manuel, { name: "B", people: ["Laura"], groupId: id });
    await spend(a, "Manuel", 5_000, ["Laura"]);
    await spend(b, "Laura", 5_000, ["Manuel"]);
    expect((await group(id)).plan).toEqual([]);
    await groups.closeGroup(db, manuel, id);
    expect((await ledger(a)).plan).toEqual([]);
    await groups.deleteGroup(db, manuel, id);
    expect(await ledger(a)).toMatchObject({ groupId: null, plan: [] });
    await ledgers.deleteLedger(db, manuel, a);
  });

  it("records one payment when two arrive together", async () => {
    const { id } = await trip();
    const t = (await group(id)).plan[0]!;
    const results = await Promise.allSettled([groups.markGroupPaid(db, manuel, id, t), groups.markGroupPaid(db, manuel, id, t)]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
  });
});

describe("people of a group", () => {
  const names = async (id: string, as = manuel) => (await group(id, as)).people.map((p) => p.name);
  const key = async (id: string, name: string) => (await group(id)).people.find((p) => p.name === name)!.key;

  it("starts a ledger with the chosen people, and keeps in the group whoever leaves one", async () => {
    const id = await groups.createGroup(db, manuel, "Paseo");
    await groups.addGroupPerson(db, manuel, id, "Laura");
    await groups.addGroupPerson(db, manuel, id, "Andrés");
    await expect(groups.addGroupPerson(db, manuel, id, "ANDRÉS")).rejects.toThrow("ya está en el grupo");
    const code = (await group(id)).inviteCode!;
    expect(await invites.findInvite(db, code, laura.id)).toMatchObject({ path: `/grupos/${id}`, name: "Paseo" });
    expect(await invites.acceptInvite(db, laura, code, { memberId: await key(id, "Laura") })).toBe(`/grupos/${id}`);
    expect((await names(id, laura)).toSorted()).toEqual(["Andrés", "Laura", "Manuel"]);

    const a = await ledgers.createLedger(db, manuel, { name: "Bote", people: ["Camila"], groupId: id, groupPeople: [await key(id, "Laura")] });
    expect((await ledger(a)).members.map((m) => [m.name, m.userId])).toEqual([["Manuel", manuel.id], ["Laura", laura.id], ["Camila", null]]);
    await expect(groups.removeGroupPerson(db, manuel, id, await key(id, "Camila"))).rejects.toThrow("algún quitt");
    await ledgers.removeMember(db, manuel, a, await memberId(a, "Camila"));
    await ledgers.removeMember(db, manuel, a, await memberId(a, "Laura"));
    expect((await names(id)).toSorted()).toEqual(["Andrés", "Camila", "Laura", "Manuel"]);
    expect(await ledger(a, laura)).toMatchObject({ canEdit: false });
    await ledgers.addMember(db, manuel, a, "Laura");
    expect(await ledger(a, laura)).toMatchObject({ canEdit: true });

    await ledgers.deleteLedger(db, manuel, a);
    expect((await names(id)).length).toBe(4);
    await expect(groups.removeGroupPerson(db, laura, id, await key(id, "Manuel"))).rejects.toThrow("creó el grupo");
    await groups.removeGroupPerson(db, laura, id, await key(id, "Camila"));
    await groups.removeGroupPerson(db, manuel, id, await key(id, "Laura"));
    expect(await groups.getGroup(db, laura, id)).toBeNull();
    await expect(ledgers.createLedger(db, manuel, { name: "X", people: [], groupId: id, groupPeople: ["name:nadie"] })).rejects.toThrow("cambiaron");
  });

  it("links a name in every ledger, with a link that can be renewed", async () => {
    const { id, a, b } = await trip();
    const code = (await group(id)).inviteCode!;
    await invites.acceptInvite(db, laura, code, { memberId: "name:laura" });
    for (const l of [a, b]) expect((await ledger(l)).members[1]!.userId).toBe(laura.id);
    await expect(invites.acceptInvite(db, otra, code, { memberId: "name:laura" })).rejects.toThrow("ya está asociado");
    await expect(invites.acceptInvite(db, otra, code, { name: "andrés" })).rejects.toThrow("ya está en la lista");
    await expect(invites.renewGroupInvite(db, laura, id)).rejects.toThrow("creó el grupo");
    await invites.unlinkMember(db, manuel, a, await memberId(a, "Laura"));
    expect(await groups.getGroup(db, laura, id)).toBeNull();
    await invites.renewGroupInvite(db, manuel, id);
    expect(await invites.findInvite(db, code, null)).toBeNull();
    await expect(invites.acceptInvite(db, laura, code, { name: "Laura 2" })).rejects.toThrow("ya no sirve");
  });
});

describe("invites", () => {
  it("links a name once, across the group, and lets others only look at ledgers they are not in", async () => {
    const { id, a, b } = await trip();
    const c = await ledgers.createLedger(db, manuel, { name: "Taxi", people: ["Andrés"], groupId: id });
    expect(await ledgers.getLedger(db, laura, a)).toBeNull();
    expect(await groups.getGroup(db, laura, id)).toBeNull();
    const inviteCode = (await ledger(a)).inviteCode!;
    await invites.acceptInvite(db, laura, inviteCode, { memberId: await memberId(a, "Laura") });
    expect((await ledger(b)).members[1]!.userId).toBe(laura.id);
    expect((await group(id, laura)).ledgers.length).toBe(3);
    expect(await ledger(c, laura)).toMatchObject({ canEdit: false, inviteCode: null });
    await expect(ledgers.addMember(db, laura, c, "X")).rejects.toThrow("Solo quienes participan");
    await expect(ledgers.renameLedger(db, laura, a, "X")).rejects.toThrow("Solo quien creó");
    await expect(invites.acceptInvite(db, otra, inviteCode, { memberId: await memberId(a, "Laura") })).rejects.toThrow("ya está asociado");
    await expect(invites.acceptInvite(db, otra, inviteCode, { name: "ANDRÉS" })).rejects.toThrow("ya está en la lista");
    await invites.acceptInvite(db, otra, inviteCode, { name: "La vecina" });
    await invites.acceptInvite(db, otra, inviteCode, { name: "Otra vez" });
    expect((await ledger(a)).members.map((m) => m.name)).toEqual(["Manuel", "Laura", "Andrés", "La vecina"]);

    await expect(invites.unlinkMember(db, laura, a, await memberId(a, "La vecina"))).rejects.toThrow("Solo quien creó");
    await invites.unlinkMember(db, manuel, a, await memberId(a, "Laura"));
    expect(await ledgers.getLedger(db, laura, b)).toBeNull();
    await invites.renewInvite(db, manuel, a);
    await expect(invites.acceptInvite(db, laura, inviteCode, { name: "Laura 2" })).rejects.toThrow("ya no sirve");
  });

  it("does not let a stranger put a ledger in someone else's group", async () => {
    const { id } = await trip();
    await expect(ledgers.createLedger(db, otra, { name: "X", people: [], groupId: id })).rejects.toThrow("No encontramos ese grupo");
  });
});

describe("payment methods", () => {
  it("always keeps one preferred, and only the owner changes them", async () => {
    await methods.addMethod(db, laura, { type: "Nequi", detail: "300" });
    await methods.addMethod(db, laura, { type: "Efectivo", detail: "" });
    const mine = async () => (await methods.methodsOf(db, [laura.id])).get(laura.id)!;
    const [nequi, cash] = await mine();
    expect([nequi!.preferred, cash!.preferred]).toEqual([true, false]);
    await methods.preferMethod(db, laura, cash!.id);
    await methods.deleteMethod(db, otra, cash!.id);
    expect((await mine())[0]).toMatchObject({ type: "Efectivo", preferred: true });
    await methods.deleteMethod(db, laura, cash!.id);
    expect(await mine()).toMatchObject([{ type: "Nequi", preferred: true }]);
  });
});
