import { PAYMENT_STATUSES, SETTLEMENT_STATUSES } from "@rakoi/domain/constants";

import type { Catalog } from "@/i18n";
import { formatAmount } from "@/lib/format";
import { joinNames } from "@/lib/names";
import type { BalancesData, ExpenseRow, SettlementRow, SimplifiedDebt } from "./types";

/**
 * Pure derivations behind the group, expense and accounts screens, kept out of
 * the components so they can be tested without rendering React Native.
 */

/** Short name per member id, as built by `shortNames`. */
type Names = Record<string, string>;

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
export function payerLabel(expense: ExpenseRow, names: Names, t: Catalog): string {
  return joinNames(
    expense.paidBy.map((p) => names[p.memberId] ?? p.displayName),
    t,
  );
}

/** "Pagaste tú", "Pagó Lucía", "Pagaron tú y Diego"; "You paid", "Lucía paid". */
export function paidBySentence(
  paidBy: ExpenseRow["paidBy"],
  names: Names,
  currentMemberId: string,
  t: Catalog,
): string {
  const others = paidBy
    .filter((p) => p.memberId !== currentMemberId)
    .map((p) => names[p.memberId] ?? p.displayName);
  if (others.length === paidBy.length) {
    if (others.length === 1) return t.expenses.paidByOne(others[0]!);
    return t.expenses.paidByMany(joinNames(others, t));
  }
  if (others.length === 0) return t.expenses.paidByYou;
  return t.expenses.paidByMany(joinNames([t.expenses.youInList, ...others], t));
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
  currentMemberId: string;
  currency: string;
  t: Catalog;
}): string {
  const entries = Object.entries(i.extras).filter(([, amount]) => amount > 0);
  if (entries.length === 0) return i.t.expenses.extrasEmpty(i.count);
  const extra = entries.reduce((sum, [, amount]) => sum + amount, 0);
  const amount = formatAmount(extra, i.currency);
  let intro = i.t.expenses.extrasIntro(amount);
  if (entries.length === 1) {
    const [memberId] = entries[0]!;
    const name = i.names[memberId];
    intro =
      memberId === i.currentMemberId
        ? i.t.expenses.extrasYouAdded(amount)
        : i.t.expenses.extrasAdded(name ?? "", amount);
  }
  if (i.total <= extra) return i.t.expenses.extrasMissingTotal(intro);
  return i.t.expenses.extrasRest(intro, formatAmount(i.total - extra, i.currency), i.count);
}

/** How far the amounts typed for each person are from the total. */
export function assignedHint(
  difference: number,
  total: number,
  currency: string,
  t: Catalog,
): string {
  if (difference < 0) return t.expenses.assignedOver(formatAmount(-difference, currency));
  if (difference > 0) return t.expenses.assignedLeft(formatAmount(difference, currency));
  return total > 0 ? t.expenses.assignedExact : t.expenses.assignedEmpty;
}

/** "Mateo a ti", "Tú a Diego". */
export function debtLabel(
  debt: SimplifiedDebt,
  names: Names,
  currentMemberId: string,
  t: Catalog,
): string {
  const from = names[debt.fromMemberId] ?? debt.fromName;
  const to = names[debt.toMemberId] ?? debt.toName;
  return debt.toMemberId === currentMemberId
    ? t.expenses.debtToYou(from)
    : t.expenses.debtBetween(from, to);
}

/** Title of the payment sheet, from your side of the debt. */
export function settleTitle(
  debt: SimplifiedDebt,
  names: Names,
  currentMemberId: string,
  t: Catalog,
): string {
  const from = names[debt.fromMemberId] ?? debt.fromName;
  const to = names[debt.toMemberId] ?? debt.toName;
  return debt.fromMemberId === currentMemberId
    ? t.expenses.settleYouPay(to)
    : t.expenses.settleTheyPay(from);
}

/** What the payment sheet has to warn about, if anything. */
export function settleHint(i: {
  debt: SimplifiedDebt;
  pending: number;
  /** The most that can be registered now, from `payableForDebt`. */
  payable: number;
  creditorIsOffline: boolean;
  names: Names;
  currency: string;
  t: Catalog;
}): string | null {
  if (i.creditorIsOffline) {
    const creditor = i.names[i.debt.toMemberId] ?? i.debt.toName;
    return i.t.expenses.settleOffline(creditor);
  }
  if (i.payable < i.debt.amount - i.pending) {
    return i.t.expenses.settleGrew(formatAmount(i.payable, i.currency));
  }
  return i.pending > 0 ? i.t.expenses.settlePending(formatAmount(i.pending, i.currency)) : null;
}

/** Closing line of the shared summary. */
export function paymentsSentence(count: number, t: Catalog): string {
  return t.expenses.payments(count);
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

/** Settlements of a debt in the currency it is shown in (`currency`, the group's). */
function settlementsOf(debt: SimplifiedDebt, settlements: SettlementRow[], currency: string) {
  return settlements.filter(
    (s) =>
      s.debtorId === debt.fromMemberId &&
      s.creditorId === debt.toMemberId &&
      (s.fromCurrency ?? currency) === currency,
  );
}

function submittedAmount(settlements: SettlementRow[]): number {
  return settlements
    .flatMap((s) => s.payments)
    .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
    .reduce((sum, p) => sum + p.amount, 0);
}

/** How much of a debt was already paid but still waits for the other person. */
export function pendingForDebt(
  debt: SimplifiedDebt,
  settlements: SettlementRow[],
  currency: string,
): number {
  return submittedAmount(settlementsOf(debt, settlements, currency));
}

/**
 * The most that can be registered now. The API books payments against the open
 * settlement of the pair, which keeps its amount when new expenses raise the
 * debt; the rest can be paid once that settlement is settled.
 */
export function payableForDebt(
  debt: SimplifiedDebt,
  settlements: SettlementRow[],
  currency: string,
): number {
  const own = settlementsOf(debt, settlements, currency);
  const open = own.find((s) => s.status !== SETTLEMENT_STATUSES.SETTLED);
  const left = debt.amount - submittedAmount(own);
  return Math.max(0, open ? Math.min(left, open.remainingAmount - submittedAmount([open])) : left);
}
