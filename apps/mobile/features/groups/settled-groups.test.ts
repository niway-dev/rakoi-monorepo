import { describe, expect, it } from "vitest";

import { groupSections, isSettled } from "./settled-groups";

type Balances = { currency: string; amountMinor: number }[];

const group = (name: string, userBalance: number, userBalancesByCurrency?: Balances) => ({
  name,
  currencyCode: "PEN",
  userBalance,
  userBalancesByCurrency,
});

const cusco = group("Viaje a Cusco", 36500, [{ currency: "PEN", amountMinor: 36500 }]);
const mancora = group("Casa en Máncora", 0, []);
const cenas = group("Cenas del viernes", -4210, [{ currency: "PEN", amountMinor: -4210 }]);
const cumple = group("Cumple de Lucía", 0, []);
const all = [cusco, mancora, cenas, cumple];

const names = (groups: { name: string }[]) => groups.map((g) => g.name);

describe("isSettled", () => {
  it("is not settled when currencies cancel each other out", () => {
    const mixed = group("Viaje", 0, [
      { currency: "PEN", amountMinor: 1000 },
      { currency: "USD", amountMinor: -1000 },
    ]);
    expect(isSettled(mixed)).toBe(false);
  });

  it("is settled with no balance in any currency", () => {
    expect(isSettled(mancora)).toBe(true);
    expect(isSettled(group("Ceros", 0, [{ currency: "USD", amountMinor: 0 }]))).toBe(true);
  });

  it("reads the single balance of an answer without the per-currency field", () => {
    expect(isSettled(group("Antiguo a mano", 0))).toBe(true);
    expect(isSettled(group("Antiguo con deuda", -500))).toBe(false);
  });
});

describe("groupSections", () => {
  const sections = (options: Partial<Parameters<typeof groupSections>[0]> = {}) =>
    groupSections({ groups: all, query: "", chosenOpen: false, ...options });

  it("splits active from settled and keeps the order of the list", () => {
    const { active, settled } = sections();
    expect(names(active)).toEqual(["Viaje a Cusco", "Cenas del viernes"]);
    expect(names(settled)).toEqual(["Casa en Máncora", "Cumple de Lucía"]);
  });

  it("starts closed when there are active groups, and follows what the person chose", () => {
    expect(sections()).toMatchObject({ open: false, canToggle: true });
    expect(sections({ chosenOpen: true })).toMatchObject({ open: true, canToggle: true });
  });

  it("is always open, with no toggle, when no group is active", () => {
    expect(sections({ groups: [mancora, cumple] })).toMatchObject({
      open: true,
      canToggle: false,
    });
  });

  it("opens while searching, so a match is never hidden", () => {
    const found = sections({ query: "mancora" });
    expect(names(found.active)).toEqual([]);
    expect(names(found.settled)).toEqual(["Casa en Máncora"]);
    expect(found).toMatchObject({ open: true, canToggle: false });
  });

  it("opens a search that matches both active and settled groups", () => {
    const found = sections({ query: "a" });
    expect(names(found.active)).toEqual(["Viaje a Cusco", "Cenas del viernes"]);
    expect(names(found.settled)).toEqual(["Casa en Máncora", "Cumple de Lucía"]);
    expect(found).toMatchObject({ open: true, canToggle: false });
  });

  it("returns to what the person had chosen when the search is blank again", () => {
    expect(sections({ query: "   " })).toMatchObject({ open: false, canToggle: true });
    expect(sections({ query: "   ", chosenOpen: true })).toMatchObject({ open: true });
  });

  it("does not open for good just because a search leaves no active group", () => {
    // "cumple" matches no active group, but the person still has some.
    expect(names(sections({ query: "cumple" }).active)).toEqual([]);
    expect(sections({ query: "" })).toMatchObject({ open: false });
  });

  it("has nothing settled to head when no group is settled or no settled one matches", () => {
    expect(sections({ groups: [cusco, cenas] }).settled).toEqual([]);
    expect(names(sections({ query: "cusco" }).active)).toEqual(["Viaje a Cusco"]);
    expect(sections({ query: "cusco" }).settled).toEqual([]);
  });

  it("leaves both lists empty when nothing matches", () => {
    expect(sections({ query: "playa" })).toMatchObject({ active: [], settled: [] });
  });

  it("is empty without groups", () => {
    expect(sections({ groups: [] })).toMatchObject({ active: [], settled: [] });
  });
});
