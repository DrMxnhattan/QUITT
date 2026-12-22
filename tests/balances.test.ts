import { describe, expect, it } from "vitest";
import { computeBalances, planTransfers, splitEqually } from "@/lib/balances";
import { formatMoney, formatSigned, parseMoney } from "@/lib/money";

describe("splitEqually", () => {
  it("gives the leftover pesos to the first participants", () => {
    expect(splitEqually(100, ["a", "b", "c"]).map((s) => s.amount)).toEqual([34, 33, 33]);
  });
  it("needs a participant", () => {
    expect(() => splitEqually(100, [])).toThrow();
  });
});

describe("computeBalances", () => {
  it("charges only the people who took part", () => {
    const b = computeBalances({
      memberIds: ["m", "l", "a"],
      expenses: [{ payerId: "m", amount: 100_000, shares: splitEqually(100_000, ["m", "l"]) }],
      payments: [],
    });
    expect(Object.fromEntries(b)).toEqual({ m: 50_000, l: -50_000, a: 0 });
  });
  it("lets somebody pay for an expense they did not take part in", () => {
    const b = computeBalances({ memberIds: ["m", "l"], expenses: [{ payerId: "m", amount: 80, shares: splitEqually(80, ["l"]) }], payments: [] });
    expect(Object.fromEntries(b)).toEqual({ m: 80, l: -80 });
  });
});

describe("planTransfers", () => {
  it("brings everybody to zero with fewer transfers than people, for many random ledgers", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 500; round++) {
      const memberIds = Array.from({ length: 2 + random(8) }, (_, i) => "p" + i);
      const expenses = Array.from({ length: 1 + random(10) }, () => {
        const amount = 1 + random(1_000_000);
        const chosen = memberIds.filter(() => random(2) === 0);
        return { payerId: memberIds[random(memberIds.length)]!, amount, shares: splitEqually(amount, chosen.length ? chosen : memberIds) };
      });
      const balances = computeBalances({ memberIds, expenses, payments: [] });
      expect([...balances.values()].reduce((a, b) => a + b, 0)).toBe(0);
      const plan = planTransfers(balances);
      expect(plan.length).toBeLessThan(memberIds.length);
      expect(plan.every((t) => t.amount > 0 && t.from !== t.to)).toBe(true);
      const after = computeBalances({ memberIds, expenses, payments: plan });
      expect([...after.values()].every((v) => v === 0)).toBe(true);
    }
  });
});

describe("money", () => {
  it("formats and reads pesos", () => {
    expect(formatMoney(1_250_000)).toBe("$ 1.250.000");
    expect(formatSigned(-900)).toBe("−$ 900");
    expect(parseMoney("$ 150.000")).toBe(150_000);
    expect(parseMoney("abc")).toBe(0);
  });
});
