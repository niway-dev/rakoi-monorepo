import type { BalancesData, PaymentRow } from "@rakoi/api-contract";
import { PAYMENT_STATUSES, SETTLEMENT_STATUSES } from "@rakoi/domain/constants";

export interface DebtRow {
  key: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  currency: string;
  amountMinor: number;
  /** The current member's side of the debt, or `null` when it is between others. */
  role: "debtor" | "creditor" | null;
  /** Already reported as paid and waiting for the creditor. */
  pendingMinor: number;
  /** The most that can be recorded right now; 0 when nothing can. */
  recordableMinor: number;
  /** An older open record allows less than what is outstanding. */
  limited: boolean;
}

export type PaymentEntry = PaymentRow & {
  currency: string;
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
};

export interface SettleUp {
  /** `null` when the debts cannot be told apart by currency. */
  debts: DebtRow[] | null;
  /** Payments to the current member that still need their answer. */
  awaitingMe: PaymentEntry[];
  history: PaymentEntry[];
}

type Options = { currentMemberId: string; groupCurrency: string };
type CurrencyDebt = NonNullable<BalancesData["simplifiedDebtsByCurrency"]>[number];

function currencyDebts(data: BalancesData, groupCurrency: string): CurrencyDebt[] | null {
  if (data.simplifiedDebtsByCurrency) return data.simplifiedDebtsByCurrency;
  // The legacy list adds currencies together, so it is only right with one.
  const oneCurrency =
    data.expenses.every((e) => (e.currencyCode ?? groupCurrency) === groupCurrency) &&
    data.settlements.every((s) => (s.fromCurrency ?? groupCurrency) === groupCurrency);
  if (!oneCurrency) return null;
  return data.simplifiedDebts.map(({ amount, ...debt }) => ({
    ...debt,
    currency: groupCurrency,
    amountMinor: amount,
  }));
}

const submitted = (payments: ReadonlyArray<PaymentRow>) =>
  payments
    .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
    .reduce((sum, p) => sum + p.amount, 0);

export function buildSettleUp(
  data: BalancesData,
  { currentMemberId, groupCurrency }: Options,
): SettleUp {
  const history: PaymentEntry[] = data.settlements
    .flatMap((s) =>
      s.payments.map((p) => ({
        ...p,
        currency: s.fromCurrency ?? groupCurrency,
        debtorId: s.debtorId,
        debtorName: s.debtorName,
        creditorId: s.creditorId,
        creditorName: s.creditorName,
      })),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const awaitingMe = history.filter(
    (p) => p.creditorId === currentMemberId && p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED,
  );

  const toRow = (debt: CurrencyDebt): DebtRow => {
    const { fromMemberId, toMemberId, currency, amountMinor } = debt;
    const role =
      fromMemberId === currentMemberId
        ? "debtor"
        : toMemberId === currentMemberId
          ? "creditor"
          : null;

    // The server books a payment on the newest open record of the pair in this
    // currency, and refuses more than what is left on it.
    const open = data.settlements
      .filter(
        (s) =>
          s.debtorId === fromMemberId &&
          s.creditorId === toMemberId &&
          (s.fromCurrency ?? groupCurrency) === currency &&
          s.status !== SETTLEMENT_STATUSES.SETTLED,
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const pendingMinor = submitted(open.flatMap((s) => s.payments));
    const outstanding = amountMinor - pendingMinor;
    const left = open[0] ? open[0].remainingAmount - submitted(open[0].payments) : outstanding;

    // One report at a time from the person who owes.
    const waiting = role === "debtor" && pendingMinor > 0;
    const recordableMinor = role === null || waiting ? 0 : Math.max(0, Math.min(outstanding, left));

    return {
      key: `${fromMemberId}-${toMemberId}-${currency}`,
      fromId: fromMemberId,
      fromName: debt.fromName,
      toId: toMemberId,
      toName: debt.toName,
      currency,
      amountMinor,
      role,
      pendingMinor,
      recordableMinor,
      limited: recordableMinor > 0 && recordableMinor < outstanding,
    };
  };

  const currencyOrder = (currency: string) => (currency === groupCurrency ? "" : currency);
  const debts =
    currencyDebts(data, groupCurrency)
      ?.map(toRow)
      .sort(
        (a, b) =>
          Number(a.role === null) - Number(b.role === null) ||
          currencyOrder(a.currency).localeCompare(currencyOrder(b.currency)),
      ) ?? null;

  return { debts, awaitingMe, history };
}

/** Whether an open sheet still shows the figures of the debt. */
export const sameDebt = (a: DebtRow, b: DebtRow) =>
  (Object.keys(a) as (keyof DebtRow)[]).every((field) => a[field] === b[field]);
