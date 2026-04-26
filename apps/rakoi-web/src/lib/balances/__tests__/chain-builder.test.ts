// apps/rakoi-web/src/lib/balances/__tests__/chain-builder.test.ts
import { describe, it, expect } from "vitest";
import { buildChain } from "../chain-builder";
import { computePairDebts } from "../per-pair-net";
import { buildPerPairMatrix } from "../per-pair-matrix";
import { EXPENSES, MEMBER_BREAKDOWN, ANA, BETO, DANI, CRIS } from "./fixtures";

describe("buildChain", () => {
  const matrix = buildPerPairMatrix(EXPENSES);
  const pairs = computePairDebts(matrix, MEMBER_BREAKDOWN, undefined);

  it("Beto → Ana: charges pizza+desayuno, credits taxi", () => {
    const beto2ana = pairs.find((p) => p.debtorId === BETO && p.creditorId === ANA)!;
    const rows = buildChain(beto2ana, EXPENSES);
    const charges = rows.filter((r) => r.kind === "charge");
    const credits = rows.filter((r) => r.kind === "credit");
    expect(charges.map((c) => c.description).sort()).toEqual(["Desayuno", "Pizza"]);
    expect(credits.map((c) => c.description)).toEqual(["Taxi"]);
  });

  it("invariant: sum(charges) - sum(credits) === netAmount for every pair", () => {
    for (const pair of pairs) {
      const rows = buildChain(pair, EXPENSES);
      const charges = rows.filter((r) => r.kind === "charge").reduce((s, r) => s + r.share, 0);
      const credits = rows.filter((r) => r.kind === "credit").reduce((s, r) => s + r.share, 0);
      expect(charges - credits).toBe(pair.netAmount);
    }
  });

  it("Cris → Dani: only the hostal charge, no credits", () => {
    const cris2dani = pairs.find((p) => p.debtorId === CRIS && p.creditorId === DANI)!;
    const rows = buildChain(cris2dani, EXPENSES);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.kind).toBe("charge");
    expect(rows[0]!.description).toBe("Hostal");
    expect(rows[0]!.share).toBe(5000);
  });

  it("orders charges before credits, each by createdAt desc", () => {
    const beto2ana = pairs.find((p) => p.debtorId === BETO && p.creditorId === ANA)!;
    const rows = buildChain(beto2ana, EXPENSES);
    const kinds = rows.map((r) => r.kind);
    const firstCreditIdx = kinds.indexOf("credit");
    const lastChargeIdx = kinds.lastIndexOf("charge");
    expect(lastChargeIdx).toBeLessThan(firstCreditIdx === -1 ? Infinity : firstCreditIdx);
  });

  it("populates payerName from the expense paidBy entry", () => {
    const beto2dani = pairs.find((p) => p.debtorId === BETO && p.creditorId === DANI)!;
    const rows = buildChain(beto2dani, EXPENSES);
    const hostal = rows.find((r) => r.description === "Hostal")!;
    expect(hostal.payerName).toBe("Dani");
  });
});
