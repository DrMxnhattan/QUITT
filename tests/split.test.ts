import { describe, expect, it } from "vitest";
import { fillAmounts, sharesOf, splitByParts } from "@/lib/split";
import { splitEqually } from "@/lib/balances";
import { MAX_AMOUNT } from "@/lib/money";

const ids = ["a", "b", "c"];
const amounts = (shares: { amount: number }[]) => shares.map((s) => s.amount);

describe("splitByParts", () => {
  const split = (amount: number, parts: number[]) => amounts(splitByParts(amount, parts.map((p, i) => ({ memberId: ids[i]!, parts: p }))));
  it("follows the parts and always adds up", () => {
    expect(split(88_000, [2, 1, 1])).toEqual([44_000, 22_000, 22_000]);
    expect(split(100, [1, 2, 4])).toEqual([15, 28, 57]);
    for (const amount of [1, 7, 100_001, MAX_AMOUNT]) {
      for (const parts of [[99, 1, 98], [1, 3, 3], [5, 7, 11]]) expect(split(amount, parts).reduce((a, b) => a + b)).toBe(amount);
    }
  });
  it("is the same as equal parts when everybody counts once", () => {
    expect(split(100, [1, 1, 1])).toEqual(amounts(splitEqually(100, ids)));
  });
});

describe("fillAmounts", () => {
  it("shares what is left among those without an amount", () => {
    expect(amounts(fillAmounts(100, ids, { b: 41 }))).toEqual([30, 41, 29]);
    expect(amounts(fillAmounts(100, ids, { b: 0 }))).toEqual([50, 0, 50]);
    expect(amounts(fillAmounts(100, ids, { a: 120 }))).toEqual([120, 0, 0]);
    expect(amounts(fillAmounts(100, ids, { a: 1, b: 2, c: 3 }))).toEqual([1, 2, 3]);
  });
});

describe("sharesOf", () => {
  const participantIds = ["c", "a"];
  it("keeps the ledger's order and the parts", () => {
    expect(sharesOf(90, ids, { participantIds, mode: "parts", values: { a: 1, c: 2 } }))
      .toEqual([{ memberId: "a", amount: 30, parts: 1 }, { memberId: "c", amount: 60, parts: 2 }]);
  });
  it("leaves out who pays nothing, and refuses amounts that do not add up", () => {
    expect(sharesOf(90, ids, { participantIds, mode: "amounts", values: { a: 0, c: 90 } })).toEqual([{ memberId: "c", amount: 90, parts: null }]);
    expect(() => sharesOf(90, ids, { participantIds, mode: "amounts", values: { a: 30, c: 50 } })).toThrow("suman $ 80 y el gasto es de $ 90");
    expect(() => sharesOf(90, ids, { participantIds, mode: "amounts", values: { a: -10, c: 100 } })).toThrow();
    // Amounts of people who do not take part do not count.
    expect(() => sharesOf(90, ids, { participantIds, mode: "amounts", values: { a: 30, b: 60 } })).toThrow("suman $ 30");
  });
  it("refuses strange parts and nobody", () => {
    for (const parts of [0, 1.5, 100]) expect(() => sharesOf(90, ids, { participantIds, mode: "parts", values: { a: 1, c: parts } })).toThrow("entre 1 y 99");
    expect(() => sharesOf(90, ids, { participantIds: [] })).toThrow("al menos una persona");
  });
});
