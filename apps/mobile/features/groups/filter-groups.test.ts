import { describe, expect, it } from "vitest";

import type { GroupSummary } from "@/features/expenses/types";
import { filterGroups } from "./filter-groups";

const group = (name: string): GroupSummary => ({
  id: name,
  name,
  description: null,
  currencyCode: "PEN",
  category: "other",
  memberCount: 2,
  totalExpenses: 0,
  expenseCount: 0,
  userBalance: 0,
});

const groups = [group("Viaje a Cusco"), group("Casa en Máncora"), group("Compras semanales")];

describe("filterGroups", () => {
  it("keeps every group when the query is empty or blank", () => {
    expect(filterGroups(groups, "")).toEqual(groups);
    expect(filterGroups(groups, "   ")).toEqual(groups);
  });

  it("ignores accents and case in both the group name and the query", () => {
    expect(filterGroups(groups, "mancora").map((g) => g.name)).toEqual(["Casa en Máncora"]);
    expect(filterGroups(groups, "MÁNCORA").map((g) => g.name)).toEqual(["Casa en Máncora"]);
    expect(filterGroups(groups, "cusco").map((g) => g.name)).toEqual(["Viaje a Cusco"]);
  });

  it("matches a part of the name and returns nothing when nothing matches", () => {
    expect(filterGroups(groups, "sem").map((g) => g.name)).toEqual(["Compras semanales"]);
    expect(filterGroups(groups, "playa")).toEqual([]);
  });
});
