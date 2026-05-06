import { describe, it, expect } from "vitest";
import { buildPerPairMatrix } from "../per-pair-matrix";
import { EXPENSES, ANA, BETO, CRIS, DANI } from "./fixtures";

describe("buildPerPairMatrix", () => {
  const matrix = buildPerPairMatrix(EXPENSES);

  it("counts a debtor's share against the expense's payer", () => {
    // Beto consumed 2000 (pizza) paid by Ana + 1600 (desayuno) paid by Ana
    expect(matrix[BETO]?.[ANA]).toBe(2000 + 1600); // pizza + desayuno
  });

  it("returns 0 for missing pairs", () => {
    expect(matrix[ANA]?.[ANA]).toBeUndefined();
  });

  it("handles members not in every expense (Dani not in cervezas)", () => {
    expect(matrix[DANI]?.[CRIS]).toBeUndefined(); // Dani never consumed in cervezas
  });

  it("sums all expenses for the canonical fixture", () => {
    expect(matrix[ANA]?.[BETO]).toBe(1500); // taxi
    expect(matrix[ANA]?.[CRIS]).toBe(2000); // cervezas
    expect(matrix[ANA]?.[DANI]).toBe(5000); // hostal

    expect(matrix[BETO]?.[ANA]).toBe(3600); // pizza + desayuno
    expect(matrix[BETO]?.[CRIS]).toBe(2000); // cervezas
    expect(matrix[BETO]?.[DANI]).toBe(5000); // hostal

    expect(matrix[CRIS]?.[ANA]).toBe(2000); // pizza
    expect(matrix[CRIS]?.[BETO]).toBe(3000); // taxi + heladería
    expect(matrix[CRIS]?.[DANI]).toBe(5000); // hostal

    expect(matrix[DANI]?.[ANA]).toBe(3600); // pizza + desayuno
    expect(matrix[DANI]?.[BETO]).toBe(3000); // taxi + heladería
  });

  it("splits multi-payer expenses proportionally", () => {
    const multiPayer = [
      {
        id: "mp1",
        description: "split paid",
        amount: 10000,
        splitType: "equal" as const,
        createdAt: new Date().toISOString(),
        paidBy: [
          { memberId: "p1", displayName: "P1", amount: 4000 },
          { memberId: "p2", displayName: "P2", amount: 6000 },
        ],
        splits: [
          { memberId: "p1", displayName: "P1", amount: 5000, extraAmount: 0 },
          { memberId: "p2", displayName: "P2", amount: 0, extraAmount: 0 },
          { memberId: "d1", displayName: "D1", amount: 5000, extraAmount: 0 },
        ],
      },
    ];
    const m = buildPerPairMatrix(multiPayer);
    // d1 owes 40% of 5000 to p1 and 60% to p2
    expect(m["d1"]?.["p1"]).toBe(2000);
    expect(m["d1"]?.["p2"]).toBe(3000);
  });

  it("includes extraAmount in the share", () => {
    const exp = [
      {
        id: "ex1",
        description: "with tip",
        amount: 5500,
        splitType: "equal" as const,
        createdAt: new Date().toISOString(),
        paidBy: [{ memberId: "p1", displayName: "P1", amount: 5500 }],
        splits: [
          { memberId: "p1", displayName: "P1", amount: 2500, extraAmount: 0 },
          { memberId: "d1", displayName: "D1", amount: 2500, extraAmount: 500 },
        ],
      },
    ];
    const m = buildPerPairMatrix(exp);
    expect(m["d1"]?.["p1"]).toBe(3000);
  });
});
