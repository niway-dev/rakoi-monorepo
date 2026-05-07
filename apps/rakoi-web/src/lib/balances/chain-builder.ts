// apps/rakoi-web/src/lib/balances/chain-builder.ts
import type { ChainRow, ExpenseRow, PairDebt } from "./types";

export function buildChain(pair: PairDebt, expenses: ExpenseRow[]): ChainRow[] {
  const charges: ChainRow[] = [];
  const credits: ChainRow[] = [];

  for (const expense of expenses) {
    if (expense.amount === 0) continue;

    // Charges: debtor consumed, creditor (or co-payer) paid
    const debtorSplit = expense.splits.find((s) => s.memberId === pair.debtorId);
    const debtorShare = debtorSplit ? debtorSplit.amount + debtorSplit.extraAmount : 0;
    if (debtorShare > 0) {
      for (const payer of expense.paidBy) {
        if (payer.memberId !== pair.creditorId) continue;
        const fraction = payer.amount / expense.amount;
        const portion = Math.round(debtorShare * fraction);
        if (portion === 0) continue;
        charges.push({
          kind: "charge",
          expenseId: expense.id,
          description: expense.description,
          expenseTotal: expense.amount,
          payerId: payer.memberId,
          payerName: payer.displayName,
          payerAmount: payer.amount,
          share: portion,
        });
      }
    }

    // Credits: creditor consumed, debtor (or co-payer) paid
    const creditorSplit = expense.splits.find((s) => s.memberId === pair.creditorId);
    const creditorShare = creditorSplit ? creditorSplit.amount + creditorSplit.extraAmount : 0;
    if (creditorShare > 0) {
      for (const payer of expense.paidBy) {
        if (payer.memberId !== pair.debtorId) continue;
        const fraction = payer.amount / expense.amount;
        const portion = Math.round(creditorShare * fraction);
        if (portion === 0) continue;
        credits.push({
          kind: "credit",
          expenseId: expense.id,
          description: expense.description,
          expenseTotal: expense.amount,
          payerId: payer.memberId,
          payerName: payer.displayName,
          payerAmount: payer.amount,
          share: portion,
        });
      }
    }
  }

  const byDateDesc = (a: { expenseId: string }, b: { expenseId: string }): number => {
    const ea = expenses.find((e) => e.id === a.expenseId)!;
    const eb = expenses.find((e) => e.id === b.expenseId)!;
    return new Date(eb.createdAt).getTime() - new Date(ea.createdAt).getTime();
  };

  charges.sort(byDateDesc);
  credits.sort(byDateDesc);

  return [...charges, ...credits];
}
