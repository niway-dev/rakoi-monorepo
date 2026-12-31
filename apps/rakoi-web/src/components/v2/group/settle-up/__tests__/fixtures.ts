import type { BalancesData, ExpenseRow, PaymentRow, SettlementRow } from "@rakoi/api-contract";

export const NAMES: Record<string, string> = {
  me: "Andrea Paredes",
  diego: "Diego Rojas",
  lucia: "Lucía Quispe",
  mateo: "Mateo Huamán",
};

export const debt = (from: string, to: string, amountMinor: number, currency = "PEN") => ({
  fromMemberId: from,
  fromName: NAMES[from]!,
  toMemberId: to,
  toName: NAMES[to]!,
  currency,
  amountMinor,
});

export const payment = (id: string, overrides: Partial<PaymentRow> = {}): PaymentRow => ({
  id,
  amount: 5000,
  method: "yape",
  status: "payment_submitted",
  submittedBy: "mateo",
  submitterName: NAMES.mateo!,
  note: null,
  disputeReason: null,
  confirmedAt: null,
  disputedAt: null,
  createdAt: "2026-12-30T17:00:00.000Z",
  ...overrides,
});

export const settlement = (
  id: string,
  debtorId: string,
  creditorId: string,
  overrides: Partial<SettlementRow> = {},
): SettlementRow => ({
  id,
  debtorId,
  debtorName: NAMES[debtorId]!,
  creditorId,
  creditorName: NAMES[creditorId]!,
  originalAmount: 32300,
  remainingAmount: 32300,
  status: "pending",
  fromCurrency: "PEN",
  createdAt: "2026-12-29T17:00:00.000Z",
  payments: [],
  ...overrides,
});

export const expense = (overrides: Partial<ExpenseRow> = {}): ExpenseRow => ({
  id: "e1",
  description: "Taxi",
  amount: 4000,
  splitType: "even",
  currencyCode: "PEN",
  createdAt: "2026-12-28T17:00:00.000Z",
  paidBy: [{ memberId: "me", displayName: NAMES.me!, amount: 4000 }],
  splits: [
    { memberId: "me", displayName: NAMES.me!, amount: 2000, extraAmount: 0 },
    { memberId: "mateo", displayName: NAMES.mateo!, amount: 2000, extraAmount: 0 },
  ],
  ...overrides,
});

export function balances(overrides: Partial<BalancesData> = {}): BalancesData {
  return {
    currentMemberId: "me",
    currencyCode: "PEN",
    totalExpenses: 0,
    expenses: [],
    memberBreakdown: [],
    simplifiedDebts: [],
    settlements: [],
    balancesByCurrency: [],
    simplifiedDebtsByCurrency: [],
    ...overrides,
  };
}
