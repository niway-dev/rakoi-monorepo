import { describe, expect, it } from "vitest";
import { canLeaveGroup, pendingCurrencies } from "../membership";
import {
  greedyMinimize,
  simplifyByCurrency,
  type CurrencyBalance,
  type LedgerBalance,
} from "../simplify";

/** Every transfer must conserve money and drive all balances to zero. */
function assertNetsToZero(balances: CurrencyBalance[]) {
  const net = new Map(balances.map((b) => [b.memberId, b.amountMinor]));
  const suggestions = greedyMinimize(balances);
  let moved = 0;
  for (const s of suggestions) {
    expect(s.amountMinor).toBeGreaterThan(0); // never a zero/negative transfer
    net.set(s.fromMemberId, net.get(s.fromMemberId)! + s.amountMinor);
    net.set(s.toMemberId, net.get(s.toMemberId)! - s.amountMinor);
    moved += s.amountMinor;
  }
  for (const v of net.values()) expect(v).toBe(0);
  const owed = balances.filter((b) => b.amountMinor > 0).reduce((a, b) => a + b.amountMinor, 0);
  expect(moved).toBe(owed); // total moved == total credit
}

describe("greedyMinimize — edges", () => {
  it("empty and all-zero inputs produce no transfers", () => {
    expect(greedyMinimize([])).toEqual([]);
    expect(greedyMinimize([{ memberId: "a", amountMinor: 0 }])).toEqual([]);
  });

  it("an unbalanced input (only debtors, or only creditors) yields nothing", () => {
    expect(greedyMinimize([{ memberId: "a", amountMinor: -100 }])).toEqual([]);
    expect(greedyMinimize([{ memberId: "a", amountMinor: 100 }])).toEqual([]);
  });

  it("one debtor split across several creditors", () => {
    assertNetsToZero([
      { memberId: "a", amountMinor: -100 },
      { memberId: "b", amountMinor: 60 },
      { memberId: "c", amountMinor: 40 },
    ]);
  });

  it("ties (equal debtors and creditors) still net to zero", () => {
    assertNetsToZero([
      { memberId: "a", amountMinor: -50 },
      { memberId: "b", amountMinor: -50 },
      { memberId: "c", amountMinor: 50 },
      { memberId: "d", amountMinor: 50 },
    ]);
  });

  it("odd-cent balances net to zero (no rounding drift)", () => {
    assertNetsToZero([
      { memberId: "a", amountMinor: -1 },
      { memberId: "b", amountMinor: -333 },
      { memberId: "c", amountMinor: 334 },
    ]);
  });
});

describe("simplifyByCurrency — edges", () => {
  it("empty ledger → no suggestions", () => {
    expect(simplifyByCurrency([])).toEqual([]);
  });

  it("a member can be debtor in one currency and creditor in another", () => {
    const balances: LedgerBalance[] = [
      { memberId: "a", currency: "PEN", amountMinor: -100 },
      { memberId: "b", currency: "PEN", amountMinor: 100 },
      { memberId: "a", currency: "JPY", amountMinor: 200 },
      { memberId: "b", currency: "JPY", amountMinor: -200 },
    ];
    const out = simplifyByCurrency(balances);
    expect(out).toContainEqual({
      fromMemberId: "a",
      toMemberId: "b",
      amountMinor: 100,
      currency: "PEN",
    });
    expect(out).toContainEqual({
      fromMemberId: "b",
      toMemberId: "a",
      amountMinor: 200,
      currency: "JPY",
    });
  });

  it("ignores zero balances (settled member in a currency)", () => {
    const out = simplifyByCurrency([
      { memberId: "a", currency: "PEN", amountMinor: 0 },
      { memberId: "b", currency: "PEN", amountMinor: 0 },
    ]);
    expect(out).toEqual([]);
  });

  it("isolates three currencies independently", () => {
    const mk = (cur: LedgerBalance["currency"]): LedgerBalance[] => [
      { memberId: "a", currency: cur, amountMinor: -10 },
      { memberId: "b", currency: cur, amountMinor: 10 },
    ];
    const out = simplifyByCurrency([...mk("PEN"), ...mk("USD"), ...mk("JPY")]);
    expect(out.map((s) => s.currency).sort()).toEqual(["JPY", "PEN", "USD"]);
  });
});

describe("membership — edges", () => {
  it("a member absent from the ledger can leave", () => {
    expect(canLeaveGroup([], "ghost")).toBe(true);
    expect(pendingCurrencies([], "ghost")).toEqual([]);
  });

  it("lists only the member's own non-zero currencies", () => {
    const balances: LedgerBalance[] = [
      { memberId: "a", currency: "PEN", amountMinor: -1 },
      { memberId: "a", currency: "USD", amountMinor: 5 },
      { memberId: "a", currency: "JPY", amountMinor: 0 },
      { memberId: "b", currency: "PEN", amountMinor: -4 },
    ];
    expect(pendingCurrencies(balances, "a").sort()).toEqual(["PEN", "USD"]);
    expect(canLeaveGroup(balances, "a")).toBe(false);
  });
});
