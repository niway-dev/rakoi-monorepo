import { PAYMENT_STATUSES } from "@rakoi/domain/constants";

import { formatAmount } from "@/lib/format";
import { joinNames } from "@/lib/names";
import type { BalancesData, ExpenseRow, SettlementRow, SimplifiedDebt } from "./types";

/**
 * Pure derivations behind the group, expense and accounts screens, kept out of
 * the components so they can be tested without rendering React Native.
 */

/** Short name per member id, as built by `shortNames`. */
type Names = Record<string, string>;

const YOU = "Tú";

export function myShare(expense: ExpenseRow, memberId: string): number {
  return expense.splits.find((s) => s.memberId === memberId)?.amount ?? 0;
}

export interface ExpenseShare {
  memberId: string;
  displayName: string;
  amount: number;
  extra: number;
  /** Part of the total, from 0 to 1. */
  ratio: number;
}

/** Everyone's part of an expense, yours first. */
export function expenseShares(expense: ExpenseRow, currentMemberId: string): ExpenseShare[] {
  const shares = expense.splits.map((s) => ({
    memberId: s.memberId,
    displayName: s.displayName,
    amount: s.amount,
    extra: s.extraAmount,
    ratio: expense.amount > 0 ? s.amount / expense.amount : 0,
  }));
  const isYou = (s: ExpenseShare) => (s.memberId === currentMemberId ? 1 : 0);
  return shares.sort((a, b) => isYou(b) - isYou(a));
}

/** Who paid. Falls back to the stored name for members who left the group. */
export function payerLabel(expense: ExpenseRow, names: Names): string {
  return joinNames(expense.paidBy.map((p) => names[p.memberId] ?? p.displayName));
}

/** Your part of each expense, largest first, with its weight in your total. */
export function spendingByExpense(expenses: ExpenseRow[], currentMemberId: string) {
  const mine = expenses
    .map((expense) => ({ expense, amount: myShare(expense, currentMemberId) }))
    .filter((e) => e.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const total = mine.reduce((sum, e) => sum + e.amount, 0);
  return {
    total,
    items: mine.map(({ expense, amount }) => ({
      id: expense.id,
      description: expense.description,
      createdAt: expense.createdAt,
      amount,
      ratio: amount / total,
    })),
  };
}

/** One sentence that explains how extras and the shared rest add up to the total. */
export function extrasSentence(i: {
  total: number;
  /** Extra per member id, in céntimos. */
  extras: Record<string, number>;
  /** How many people share the rest. */
  count: number;
  names: Names;
  currency: string;
}): string {
  const entries = Object.entries(i.extras).filter(([, amount]) => amount > 0);
  if (entries.length === 0) {
    return `Suma lo que alguien pidió de más. El resto se divide entre ${i.count}.`;
  }
  const extra = entries.reduce((sum, [, amount]) => sum + amount, 0);
  const amount = formatAmount(extra, i.currency);
  const name = i.names[entries[0]![0]];
  let intro = `Hay ${amount} en extras.`;
  if (entries.length === 1) {
    intro = name === YOU ? `Pediste ${amount} más.` : `${name} pidió ${amount} más.`;
  }
  return `${intro} Los otros ${formatAmount(i.total - extra, i.currency)} van entre ${i.count}.`;
}

/** "Mateo a ti", "Tú a Diego". */
export function debtLabel(debt: SimplifiedDebt, names: Names): string {
  const from = names[debt.fromMemberId] ?? debt.fromName;
  const to = names[debt.toMemberId] ?? debt.toName;
  return `${from} a ${to === YOU ? "ti" : to}`;
}

/** Title of the payment sheet, from your side of the debt. */
export function settleTitle(debt: SimplifiedDebt, names: Names): string {
  const from = names[debt.fromMemberId] ?? debt.fromName;
  const to = names[debt.toMemberId] ?? debt.toName;
  return from === YOU ? `Le pagas a ${to}` : `${from} te paga`;
}

const COUNTS = ["Un", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho", "Nueve", "Diez"];

/** Closing line of the shared summary. */
export function paymentsSentence(count: number): string {
  if (count === 0) return "Todos están a mano.";
  return `${COUNTS[count - 1] ?? count} ${count === 1 ? "pago" : "pagos"} y quedan a mano.`;
}

export interface PendingPayment {
  id: string;
  groupId: string;
  groupName: string;
  from: string;
  amount: number;
  currency: string;
  method: string;
  createdAt: string;
}

/** Payments others say they made to you and that you have not confirmed yet. */
export function pendingPayments(
  balances: BalancesData,
  group: { id: string; name: string },
): PendingPayment[] {
  return balances.settlements
    .filter((s) => s.creditorId === balances.currentMemberId)
    .flatMap((s) =>
      s.payments
        .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
        .map((p) => ({
          id: p.id,
          groupId: group.id,
          groupName: group.name,
          from: p.submitterName,
          amount: p.amount,
          currency: s.fromCurrency ?? balances.currencyCode,
          method: p.method,
          createdAt: p.createdAt,
        })),
    );
}

/** How much of a debt was already paid but still waits for the other person. */
export function pendingForDebt(debt: SimplifiedDebt, settlements: SettlementRow[]): number {
  return settlements
    .filter((s) => s.debtorId === debt.fromMemberId && s.creditorId === debt.toMemberId)
    .flatMap((s) => s.payments)
    .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
    .reduce((sum, p) => sum + p.amount, 0);
}
