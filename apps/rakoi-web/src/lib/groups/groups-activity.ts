export type ActivityLabel =
  | { kind: "expense_you_added"; description: string }
  | { kind: "expense_paid"; payer: string; description: string }
  | { kind: "expense_multiple"; description: string }
  | { kind: "settlement_you_settled"; creditor: string }
  | { kind: "settlement_settled_with_you"; debtor: string }
  | { kind: "settlement_third_party"; debtor: string; creditor: string };

export type ActivityItem = {
  id: string;
  type: "expense" | "settlement";
  label: ActivityLabel;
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
    let label: ActivityLabel;
    if (e.paidBy.length > 1) {
      label = { kind: "expense_multiple", description: e.description };
    } else {
      const payer = e.paidBy[0];
      if (payer?.memberId === currentMemberId) {
        label = { kind: "expense_you_added", description: e.description };
      } else {
        label = {
          kind: "expense_paid",
          payer: payer?.displayName ?? "Someone",
          description: e.description,
        };
      }
    }
    return { id: e.id, type: "expense", label, amount: e.amount, date: new Date(e.createdAt) };
  });

  const settlementItems: ActivityItem[] = settlements.map((s) => {
    let label: ActivityLabel;
    if (s.debtorId === currentMemberId) {
      label = { kind: "settlement_you_settled", creditor: s.creditorName };
    } else if (s.creditorId === currentMemberId) {
      label = { kind: "settlement_settled_with_you", debtor: s.debtorName };
    } else {
      label = { kind: "settlement_third_party", debtor: s.debtorName, creditor: s.creditorName };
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
