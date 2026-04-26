import type { ExpenseRow } from "./types";

export type PerPairMatrix = Record<string, Record<string, number>>;

export function buildPerPairMatrix(expenses: ExpenseRow[]): PerPairMatrix {
  const matrix: PerPairMatrix = {};

  for (const expense of expenses) {
    if (expense.paidBy.length === 0 || expense.amount === 0) continue;

    for (const split of expense.splits) {
      const totalShare = split.amount + split.extraAmount;
      if (totalShare === 0) continue;

      for (const payer of expense.paidBy) {
        if (payer.memberId === split.memberId) continue;
        const fraction = payer.amount / expense.amount;
        const portion = Math.round(totalShare * fraction);
        if (portion === 0) continue;

        const row = matrix[split.memberId] ?? (matrix[split.memberId] = {});
        row[payer.memberId] = (row[payer.memberId] ?? 0) + portion;
      }
    }
  }

  return matrix;
}
