import { useMemo } from "react";
import {
  buildPerPairMatrix,
  computePairDebts,
  buildConsolidationMap,
  type PairDebt,
  type ConsolidationEntry,
  type ExpenseRow,
  type MemberBreakdown,
  type SimplifiedDebt,
} from "@/lib/balances";

type Input = {
  expenses: ExpenseRow[];
  memberBreakdown: MemberBreakdown[];
  simplifiedDebts: SimplifiedDebt[];
  currentMemberId: string | undefined;
};

type Output = {
  pairDebts: PairDebt[];
  consolidationMap: Record<string, ConsolidationEntry>;
};

export function useBalancesDerived(input: Input): Output {
  const { expenses, memberBreakdown, simplifiedDebts, currentMemberId } = input;

  const pairDebts = useMemo(() => {
    const matrix = buildPerPairMatrix(expenses);
    return computePairDebts(matrix, memberBreakdown, currentMemberId);
  }, [expenses, memberBreakdown, currentMemberId]);

  const consolidationMap = useMemo(
    () => buildConsolidationMap(pairDebts, simplifiedDebts),
    [pairDebts, simplifiedDebts],
  );

  return { pairDebts, consolidationMap };
}
