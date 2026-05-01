export type ActivityItem = {
  id: string;
  type: "expense" | "settlement";
  label: string;
  amount: number;
  date: Date;
};

type ActivityExpenseInput = {
  id: string;
  description: string;
  amount: number;
  createdAt: Date | string;
  paidBy: readonly { memberId: string; displayName: string }[];
};

type ActivitySettlementInput = {
  id: string;
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  originalAmount: number;
  createdAt: Date | string;
};

export function deriveRecentActivity(
  expenses: readonly ActivityExpenseInput[],
  settlements: readonly ActivitySettlementInput[],
  currentMemberId: string | null,
  limit = 3,
): ActivityItem[] {
  const expenseItems: ActivityItem[] = expenses.map((e) => {
    let label: string;
    if (e.paidBy.length > 1) {
      label = `Multiple paid '${e.description}'`;
    } else {
      const payer = e.paidBy[0];
      if (payer?.memberId === currentMemberId) {
        label = `You added '${e.description}'`;
      } else {
        label = `${payer?.displayName ?? "Someone"} paid '${e.description}'`;
      }
    }
    return { id: e.id, type: "expense", label, amount: e.amount, date: new Date(e.createdAt) };
  });

  const settlementItems: ActivityItem[] = settlements.map((s) => {
    let label: string;
    if (s.debtorId === currentMemberId) {
      label = `You settled with ${s.creditorName}`;
    } else if (s.creditorId === currentMemberId) {
      label = `${s.debtorName} settled with you`;
    } else {
      label = `${s.debtorName} settled with ${s.creditorName}`;
    }
    return {
      id: s.id,
      type: "settlement",
      label,
      amount: s.originalAmount,
      date: new Date(s.createdAt),
    };
  });

  return [...expenseItems, ...settlementItems]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, limit);
}
