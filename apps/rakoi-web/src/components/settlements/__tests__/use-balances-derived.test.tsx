import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useBalancesDerived } from "../use-balances-derived";
import {
  EXPENSES,
  MEMBER_BREAKDOWN,
  SIMPLIFIED_DEBTS,
  ANA,
  BETO,
  DANI,
} from "@/lib/balances/__tests__/fixtures";
import { simplifiedDebtId } from "@/lib/balances";

describe("useBalancesDerived", () => {
  it("returns memoized pairDebts and consolidationMap", () => {
    const { result } = renderHook(() =>
      useBalancesDerived({
        expenses: EXPENSES,
        memberBreakdown: MEMBER_BREAKDOWN,
        simplifiedDebts: SIMPLIFIED_DEBTS,
        currentMemberId: ANA,
      }),
    );
    expect(result.current.pairDebts).toHaveLength(5);
    const beto2dani = result.current.consolidationMap[simplifiedDebtId(BETO, DANI)];
    expect(beto2dani?.components).toHaveLength(2);
  });

  it("returns same reference on rerender with identical inputs", () => {
    const props = {
      expenses: EXPENSES,
      memberBreakdown: MEMBER_BREAKDOWN,
      simplifiedDebts: SIMPLIFIED_DEBTS,
      currentMemberId: ANA,
    };
    const { result, rerender } = renderHook((p: typeof props) => useBalancesDerived(p), {
      initialProps: props,
    });
    const first = result.current;
    rerender(props);
    expect(result.current.pairDebts).toBe(first.pairDebts);
    expect(result.current.consolidationMap).toBe(first.consolidationMap);
  });
});
