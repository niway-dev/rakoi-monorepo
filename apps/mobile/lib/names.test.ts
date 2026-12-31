import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { es } from "@/i18n/es";
import { firstName, groupInitials, initials, joinNames, shortNames } from "./names";

describe("initials", () => {
  it("takes the first letter of the first two words", () => {
    expect(initials("Andrea Salas")).toBe("AS");
    expect(initials("diego")).toBe("DI");
    expect(initials("  ")).toBe("?");
  });
});

describe("groupInitials", () => {
  it("uses the place when the name has one, and skips linking words", () => {
    expect(groupInitials("Viaje a Cusco")).toBe("CU");
    expect(groupInitials("Casa en Máncora")).toBe("MA");
    expect(groupInitials("Cenas del viernes")).toBe("CV");
    expect(groupInitials("Compras semanales")).toBe("CS");
  });
});

describe("shortNames", () => {
  it("shows Tú for the current member and first names for the rest", () => {
    const names = shortNames(
      [
        { id: "a", displayName: "Andrea Salas" },
        { id: "d", displayName: "Diego Ramos" },
      ],
      "a",
      es,
    );
    expect(names).toEqual({ a: "Tú", d: "Diego" });
  });

  it("says You in English", () => {
    const names = shortNames(
      [
        { id: "a", displayName: "Andrea Salas" },
        { id: "d", displayName: "Diego Ramos" },
      ],
      "a",
      en,
    );
    expect(names).toEqual({ a: "You", d: "Diego" });
  });

  it("keeps the full name when two members share the first one", () => {
    const names = shortNames(
      [
        { id: "1", displayName: "Diego Ramos" },
        { id: "2", displayName: "Diego Paz" },
        { id: "3", displayName: "Lucía Torres" },
      ],
      "3",
      es,
    );
    expect(names).toEqual({ "1": "Diego Ramos", "2": "Diego Paz", "3": "Tú" });
  });
});

describe("joinNames", () => {
  it("lists two names and counts the rest", () => {
    expect(joinNames(["Lucía"], es)).toBe("Lucía");
    expect(joinNames(["Lucía", "Diego"], es)).toBe("Lucía y Diego");
    expect(joinNames(["Lucía", "Diego", "Tú"], es)).toBe("Lucía y 2 más");
  });

  it("joins them in English", () => {
    expect(joinNames(["Lucía", "Diego"], en)).toBe("Lucía and Diego");
    expect(joinNames(["Lucía", "Diego", "You"], en)).toBe("Lucía and 2 more");
  });
});

describe("firstName", () => {
  it("keeps what people call someone by", () => {
    expect(firstName(" Lucía  Paredes ")).toBe("Lucía");
    expect(firstName("Diego")).toBe("Diego");
  });
});
