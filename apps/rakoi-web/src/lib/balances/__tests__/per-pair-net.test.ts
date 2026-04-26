// apps/rakoi-web/src/lib/balances/__tests__/per-pair-net.test.ts
import { describe, it, expect } from "vitest";
import { computePairDebts } from "../per-pair-net";
import { buildPerPairMatrix } from "../per-pair-matrix";
import { EXPENSES, MEMBER_BREAKDOWN, ANA, BETO, CRIS, DANI } from "./fixtures";

describe("computePairDebts", () => {
  const matrix = buildPerPairMatrix(EXPENSES);
  const pairs = computePairDebts(matrix, MEMBER_BREAKDOWN, ANA);

  it("returns exactly the 5 net pairs from the spec", () => {
    expect(pairs).toHaveLength(5);
  });

  it("contains Beto → Ana S/21", () => {
    const p = pairs.find((d) => d.debtorId === BETO && d.creditorId === ANA);
    expect(p?.netAmount).toBe(2100);
    expect(p?.rawForward).toBe(3600);
    expect(p?.rawReverse).toBe(1500);
  });

  it("contains Ana → Dani S/14", () => {
    const p = pairs.find((d) => d.debtorId === ANA && d.creditorId === DANI);
    expect(p?.netAmount).toBe(1400);
  });

  it("contains Cris → Beto S/10", () => {
    const p = pairs.find((d) => d.debtorId === CRIS && d.creditorId === BETO);
    expect(p?.netAmount).toBe(1000);
  });

  it("contains Beto → Dani S/20", () => {
    const p = pairs.find((d) => d.debtorId === BETO && d.creditorId === DANI);
    expect(p?.netAmount).toBe(2000);
  });

  it("contains Cris → Dani S/50", () => {
    const p = pairs.find((d) => d.debtorId === CRIS && d.creditorId === DANI);
    expect(p?.netAmount).toBe(5000);
  });

  it("excludes pairs that net to zero (Ana ↔ Cris)", () => {
    const present = pairs.find(
      (d) =>
        (d.debtorId === ANA && d.creditorId === CRIS) ||
        (d.debtorId === CRIS && d.creditorId === ANA),
    );
    expect(present).toBeUndefined();
  });

  it("sorts pairs involving currentMemberId first", () => {
    const ownIds = pairs
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.debtorId === ANA || d.creditorId === ANA)
      .map(({ i }) => i);
    const otherIds = pairs
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.debtorId !== ANA && d.creditorId !== ANA)
      .map(({ i }) => i);
    if (ownIds.length > 0 && otherIds.length > 0) {
      expect(Math.max(...ownIds)).toBeLessThan(Math.min(...otherIds));
    }
  });

  it("uses display names from member breakdown", () => {
    const p = pairs.find((d) => d.debtorId === BETO && d.creditorId === ANA);
    expect(p?.debtorName).toBe("Beto");
    expect(p?.creditorName).toBe("Ana");
  });

  it("balances the totals against memberBreakdown.balance", () => {
    for (const member of MEMBER_BREAKDOWN) {
      const credits = pairs
        .filter((p) => p.creditorId === member.memberId)
        .reduce((s, p) => s + p.netAmount, 0);
      const debts = pairs
        .filter((p) => p.debtorId === member.memberId)
        .reduce((s, p) => s + p.netAmount, 0);
      expect(credits - debts).toBe(member.balance);
    }
  });
});
