// apps/rakoi-web/src/lib/balances/__tests__/consolidation-map.test.ts
import { describe, it, expect } from "vitest";
import { buildConsolidationMap } from "../consolidation-map";
import { computePairDebts } from "../per-pair-net";
import { buildPerPairMatrix } from "../per-pair-matrix";
import { simplifiedDebtId } from "../types";
import { EXPENSES, MEMBER_BREAKDOWN, SIMPLIFIED_DEBTS, ANA, BETO, CRIS, DANI } from "./fixtures";

describe("buildConsolidationMap", () => {
  const matrix = buildPerPairMatrix(EXPENSES);
  const pairs = computePairDebts(matrix, MEMBER_BREAKDOWN, undefined);
  const map = buildConsolidationMap(pairs, SIMPLIFIED_DEBTS);

  it("decomposes Cris → Dani S/60 into S/50 direct + S/10 redirected from Cris→Beto", () => {
    const entry = map[simplifiedDebtId(CRIS, DANI)];
    expect(entry?.components).toHaveLength(2);
    const direct = entry?.components.find((c) => c.isDirect);
    const redirect = entry?.components.find((c) => !c.isDirect);
    expect(direct?.amountAbsorbed).toBe(5000);
    expect(direct?.pairDebt.creditorId).toBe(DANI);
    expect(redirect?.amountAbsorbed).toBe(1000);
    expect(redirect?.pairDebt.creditorId).toBe(BETO);
  });

  it("decomposes Beto → Dani S/24 into S/20 direct + S/4 redirected from Beto→Ana", () => {
    const entry = map[simplifiedDebtId(BETO, DANI)];
    expect(entry?.components).toHaveLength(2);
    const direct = entry?.components.find((c) => c.isDirect);
    const redirect = entry?.components.find((c) => !c.isDirect);
    expect(direct?.amountAbsorbed).toBe(2000);
    expect(redirect?.amountAbsorbed).toBe(400);
    expect(redirect?.pairDebt.creditorId).toBe(ANA);
  });

  it("decomposes Beto → Ana S/7 into a partial direct of S/7", () => {
    const entry = map[simplifiedDebtId(BETO, ANA)];
    expect(entry?.components).toHaveLength(1);
    expect(entry?.components[0]?.isDirect).toBe(true);
    expect(entry?.components[0]?.amountAbsorbed).toBe(700);
  });

  it("components per entry sum to the simplified debt amount", () => {
    for (const sd of SIMPLIFIED_DEBTS) {
      const entry = map[simplifiedDebtId(sd.fromMemberId, sd.toMemberId)];
      const sum = entry?.components.reduce((s, c) => s + c.amountAbsorbed, 0);
      expect(sum).toBe(sd.amount);
    }
  });

  it("total absorbed across all entries equals total simplified debts", () => {
    const totalConsumed = Object.values(map).reduce(
      (s, entry) => s + entry.components.reduce((e, c) => e + c.amountAbsorbed, 0),
      0,
    );
    const totalSimplified = SIMPLIFIED_DEBTS.reduce((s, sd) => s + sd.amount, 0);
    expect(totalConsumed).toBe(totalSimplified);
  });
});
