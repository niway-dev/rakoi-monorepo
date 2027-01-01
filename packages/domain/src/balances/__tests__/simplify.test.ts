import { describe, expect, it } from "vitest";
import { canLeaveGroup, pendingCurrencies } from "../membership";
import { greedyMinimize, simplifyByCurrency, type LedgerBalance } from "../simplify";

describe("greedyMinimize (single currency)", () => {
  it("matches largest debtor to largest creditor", () => {
    // a owes 100, b owes 50, c is owed 150
    const out = greedyMinimize([
      { memberId: "a", amountMinor: -100 },
      { memberId: "b", amountMinor: -50 },
      { memberId: "c", amountMinor: 150 },
    ]);
    expect(out).toEqual([
      { fromMemberId: "a", toMemberId: "c", amountMinor: 100 },
      { fromMemberId: "b", toMemberId: "c", amountMinor: 50 },
    ]);
  });

  it("returns nothing when everyone is settled", () => {
    expect(greedyMinimize([{ memberId: "a", amountMinor: 0 }])).toEqual([]);
  });

  it("suggested transfers net every balance to zero", () => {
    const balances = [
      { memberId: "a", amountMinor: -70 },
      { memberId: "b", amountMinor: -30 },
      { memberId: "c", amountMinor: 40 },
      { memberId: "d", amountMinor: 60 },
    ];
    const net = new Map(balances.map((b) => [b.memberId, b.amountMinor]));
    for (const s of greedyMinimize(balances)) {
      net.set(s.fromMemberId, net.get(s.fromMemberId)! + s.amountMinor);
      net.set(s.toMemberId, net.get(s.toMemberId)! - s.amountMinor);
    }
    for (const v of net.values()) expect(v).toBe(0);
  });
});

describe("simplifyByCurrency", () => {
  it("keeps currencies isolated — never nets cross-currency", () => {
    const balances: LedgerBalance[] = [
      { memberId: "a", currency: "PEN", amountMinor: -4500 },
      { memberId: "b", currency: "PEN", amountMinor: 4500 },
      { memberId: "a", currency: "JPY", amountMinor: -3200 },
      { memberId: "b", currency: "JPY", amountMinor: 3200 },
    ];
    const out = simplifyByCurrency(balances);
    expect(out).toHaveLength(2);
    expect(out).toContainEqual({
      fromMemberId: "a",
      toMemberId: "b",
      amountMinor: 4500,
      currency: "PEN",
    });
    expect(out).toContainEqual({
      fromMemberId: "a",
      toMemberId: "b",
      amountMinor: 3200,
      currency: "JPY",
    });
  });
});

describe("membership (multi-currency leave check)", () => {
  const balances: LedgerBalance[] = [
    { memberId: "a", currency: "PEN", amountMinor: -4500 },
    { memberId: "a", currency: "JPY", amountMinor: 0 },
    { memberId: "b", currency: "PEN", amountMinor: 0 },
  ];

  it("lists currencies with a pending balance", () => {
    expect(pendingCurrencies(balances, "a")).toEqual(["PEN"]);
    expect(pendingCurrencies(balances, "b")).toEqual([]);
  });

  it("canLeaveGroup only when settled in every currency", () => {
    expect(canLeaveGroup(balances, "a")).toBe(false);
    expect(canLeaveGroup(balances, "b")).toBe(true);
  });
});
