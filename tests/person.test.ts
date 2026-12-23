import { describe, expect, it } from "vitest";
import { countries, isCountry } from "@/lib/countries";
import { ageOn, findOwnName, isBirthDate, personColumns, splitName } from "@/lib/person";

const input = { names: "Ana", surnames: "Rojas", birthDate: "1990-05-10", country: "CO", city: "Cali" };

describe("splitName", () => {
  it("separates by spaces, in capitals", () => {
    expect(splitName("  josé   andrés ", 3)).toEqual(["JOSÉ", "ANDRÉS"]);
    expect(splitName("Peña Muñoz", 2)).toEqual(["PEÑA", "MUÑOZ"]);
    expect(splitName("Rojas", 2)).toEqual(["ROJAS"]);
  });
  it("keeps compound surnames together", () => {
    expect(splitName("De la Cruz Pérez", 2)).toEqual(["DE LA CRUZ", "PÉREZ"]);
    expect(splitName("Pérez de la Cruz", 2)).toEqual(["PÉREZ", "DE LA CRUZ"]);
    expect(splitName("María de los Ángeles", 3)).toEqual(["MARÍA", "DE LOS ÁNGELES"]);
    expect(splitName("San Juan", 2)).toEqual(["SAN JUAN"]);
  });
  it("loses nothing", () => {
    expect(splitName("Ana María Luisa Isabel", 3)).toEqual(["ANA", "MARÍA", "LUISA ISABEL"]);
    for (const text of ["DE", "LA", "PÉREZ DE", "A B C D E", "DE LA", "ORTEGA Y GASSET Y LÓPEZ"]) {
      for (const max of [2, 3]) expect(splitName(text, max).join(" ")).toBe(text);
    }
  });
});

describe("personColumns", () => {
  it("shows others the first name and surname", () => {
    expect(personColumns({ ...input, names: "Ana María", surnames: "de la Cruz Rojas", city: " Santa  Marta " })).toEqual({
      name: "ANA DE LA CRUZ", firstName: "ANA", secondName: "MARÍA", thirdName: null, firstSurname: "DE LA CRUZ", secondSurname: "ROJAS",
      birthDate: "1990-05-10", country: "CO", city: "Santa Marta",
    });
  });
});

it("counts full years", () => {
  expect(ageOn("2026-05-09", "1990-05-10")).toBe(35);
  expect(ageOn("2026-05-10", "1990-05-10")).toBe(36);
  expect(ageOn("2026-02-28", "2004-02-29")).toBe(21);
  expect(isBirthDate("2026-05-11", "2026-05-10")).toBe(false);
  expect(isBirthDate("0199-05-10", "2026-05-10")).toBe(false);
});

it("finds the own name as friends write it, unless there are two", () => {
  const list = (...names: string[]) => names.map((name) => ({ name }));
  expect(findOwnName(list("Andrés", "Laura"), "LAURA ROJAS")?.name).toBe("Laura");
  expect(findOwnName(list("Laura", "laura rojas"), "LAURA ROJAS")?.name).toBe("laura rojas");
  expect(findOwnName(list("Laura", "laura"), "LAURA ROJAS")).toBeUndefined();
  expect(findOwnName(list("Lau", "Laura Gómez", "😀"), "LAURA ROJAS")).toBeUndefined();
});

it("lists every country once, with Colombia first", () => {
  const all = countries();
  expect(all[0]).toEqual({ code: "CO", name: "Colombia" });
  expect(new Set(all.map(({ name }) => name)).size).toBe(all.length);
  expect(all.every(({ code, name }) => code !== name)).toBe(true);
  expect(isCountry("XX")).toBe(false);
});
