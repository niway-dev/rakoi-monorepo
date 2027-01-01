export type Group = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  type: string;
  category: string;
  pinnedAt: Date | null;
  importantAt: Date | null;
  archivedAt: Date | null;
};

export type GroupMember = {
  id: string;
  groupId: string;
  userId: string | null;
  displayName: string;
  role: string;
  nickname: string | null;
  isOffline: boolean;
  invitedBy: string | null;
  claimedAt: Date | null;
  joinedAt: Date;
  leftAt: Date | null;
  pinnedAt: Date | null;
};

export type Expense = {
  id: string;
  groupId: string;
  description: string;
  amount: number;
  currencyCode: string;
  splitType: string;
  imageUrl: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
};

export type Settlement = {
  id: string;
  groupId: string;
  debtorId: string;
  creditorId: string;
  originalAmount: number;
  remainingAmount: number;
  overpaymentAmount: number;
  status: string;
  billingPeriodId: string | null;
  // Multi-currency (doc 05). All amounts (original/remaining + payment.amount)
  // stay denominated in `fromCurrency` — the debt's currency. `toCurrency`/`rate`
  // are audit metadata for what was actually transferred; NULL rate = same
  // currency (implicit 1). The balance engine only ever reads `fromCurrency`.
  fromCurrency: string | null;
  toCurrency: string | null;
  rate: string | null;
  rateSource: string | null;
  // What was actually paid in `toCurrency` for a cross settlement.
  toAmount: number | null;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
  deletedAt: Date | null;
};

export type Payment = {
  id: string;
  settlementId: string;
  amount: number;
  method: string;
  status: string;
  submittedBy: string;
  note: string | null;
  disputeReason: string | null;
  submittedAt: Date;
  confirmedAt: Date | null;
  disputedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type RecurringConfig = {
  id: string;
  groupId: string;
  name: string;
  amount: number;
  frequency: string;
  billingDay: number;
  splitMode: string;
  customSplits: string | null;
  payerId: string;
  memberIds: string | null;
  startDate: Date;
  isActive: boolean;
  /** Day the next cycle is due (UTC midnight). Null while paused or not scheduled yet. */
  nextDueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type BillingPeriod = {
  id: string;
  groupId: string;
  /** The recurring item that created it. Null on periods older than that link. */
  recurringConfigId: string | null;
  periodStart: Date;
  periodEnd: Date;
  totalAmount: number;
  expenseId: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type MemberBalance = {
  totalPaid: number;
  totalOwed: number;
  totalSent: number;
  totalReceived: number;
  balance: number;
};

export type GroupInvite = {
  id: string;
  groupId: string;
  code: string;
  createdBy: string;
  maxUses: number | null;
  useCount: number;
  expiresAt: Date | null;
  deactivatedAt: Date | null;
  createdAt: Date;
};

export type Friendship = {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type Notification = {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  data: string | null;
  isRead: boolean;
  createdAt: Date;
};

export type ShareSummary = {
  id: string;
  groupId: string;
  createdBy: string;
  slug: string;
  snapshot: string;
  viewCount: number;
  expiresAt: Date | null;
  deactivatedAt: Date | null;
  createdAt: Date;
};

import type { LedgerEntryType } from "../constants/ledger";

export type LedgerEntry = {
  id: string;
  userId: string;
  type: LedgerEntryType;
  amount: number;
  currency: string;
  category: string;
  description: string;
  date: Date;
  receiptUrl: string | null;
  note: string | null;
  source: string;
  sourceId: string | null;
  syncStatus: string;
  status: string;
  confirmedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type RecurringBill = {
  id: string;
  userId: string;
  name: string;
  amount: number;
  currency: string;
  category: string;
  type: LedgerEntryType;
  dueDayOfMonth: number;
  active: boolean;
  createdAt: Date;
};

export type RecurringBillEntry = {
  id: string;
  recurringBillId: string;
  userId: string;
  month: string;
  dueDate: Date;
  paidAt: Date | null;
  ledgerEntryId: string | null;
  amountOverride: number | null;
  note: string | null;
  createdAt: Date;
};

/**
 * A stored exchange rate (doc 03/06). `rate` is a decimal STRING (never float);
 * the conversion arithmetic (doc 05) scales it to integers. USD-pivot: only
 * `USD → X` pairs are persisted; cross-rates are derived.
 */
export type ExchangeRate = {
  id: string;
  baseCurrency: string; // 'USD' pivot for now
  quoteCurrency: string;
  rate: string; // decimal as string, e.g. "3.75420000"
  rateDate: string; // YYYY-MM-DD
  fetchedAt: Date;
  source: string; // 'exchangerate_host' | 'frankfurter' | 'manual'
};

export type PendingBillCard = {
  entryId: string | null; // ledger_entry.id — null if no ledger entry yet (LEFT JOIN safety)
  billEntryId: string; // recurring_bill_entry.id — used for override mutation
  billId: string; // recurring_bill.id
  name: string;
  category: string;
  amount: number; // centimos: COALESCE(amountOverride, bill.amount)
  baseAmount: number; // centimos: bill template amount, always from recurring_bill.amount
  currency: string;
  dueDate: Date;
  note: string | null;
  status: string; // ledger_entry.status: 'pending' | 'skipped'
};

export type PaidBillCard = PendingBillCard & {
  paidAt: Date; // recurring_bill_entry.paid_at
};

/** A recurring income card for a month, whether or not it has been confirmed. */
export type IncomeCard = PendingBillCard & {
  paidAt: Date | null; // recurring_bill_entry.paid_at
};

export type GroupRecurringItem = {
  configId: string;
  groupId: string;
  groupName: string;
  name: string;
  amount: number;
  currency: string;
  frequency: string;
  userShare: number;
};
