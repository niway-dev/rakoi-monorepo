import { useMemo, useState } from "react";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { getMemberColor, type MemberColor } from "@/lib/member-color";

export interface UseExpensesMatrixInput {
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
}

export interface MemberStats {
  paid: number;
  share: number;
  net: number;
}

export interface UseExpensesMatrixResult {
  selectedMemberId: string;
  setSelectedMemberId: (id: string) => void;

  selected: GroupMember;
  selectedColor: MemberColor;
  selectedStats: MemberStats;
  isYouSelected: boolean;

  memberShares: Record<string, number>;
  grandTotal: number;
}

function computeStats(memberId: string, expenses: ExpenseRow[]): MemberStats {
  let paid = 0;
  let share = 0;
  for (const e of expenses) {
    for (const p of e.paidBy) if (p.memberId === memberId) paid += p.amount;
    for (const s of e.splits) if (s.memberId === memberId) share += s.amount;
  }
  return { paid, share, net: paid - share };
}

export function useExpensesMatrix(input: UseExpensesMatrixInput): UseExpensesMatrixResult {
  const { expenses, members, currentMemberId } = input;
  const [selectedMemberId, setSelectedMemberId] = useState(currentMemberId);

  const memberShares = useMemo(() => {
    const sums: Record<string, number> = {};
    for (const m of members) sums[m.id] = 0;
    for (const e of expenses) {
      for (const s of e.splits) {
        if (s.memberId in sums) sums[s.memberId]! += s.amount;
      }
    }
    return sums;
  }, [members, expenses]);

  const grandTotal = useMemo(() => expenses.reduce((acc, e) => acc + e.amount, 0), [expenses]);

  const selected = useMemo(
    () => members.find((m) => m.id === selectedMemberId) ?? members[0]!,
    [members, selectedMemberId],
  );

  const selectedStats = useMemo(() => computeStats(selected.id, expenses), [selected.id, expenses]);

  const selectedColor = useMemo(() => getMemberColor(selected.id), [selected.id]);

  const isYouSelected = selected.id === currentMemberId;

  return {
    selectedMemberId,
    setSelectedMemberId,
    selected,
    selectedColor,
    selectedStats,
    isYouSelected,
    memberShares,
    grandTotal,
  };
}
