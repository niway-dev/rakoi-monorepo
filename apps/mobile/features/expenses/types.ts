/**
 * Wire types for the expense/group slice, mirroring `@rakoi/api-contract`
 * (groups.contract.ts). Kept local for now so the mobile PR is self-contained;
 * a follow-up can derive these from the contract to drop the duplication.
 * Amounts are always integer céntimos.
 */

export interface CurrencyAmount {
  currency: string;
  amountMinor: number;
}

export interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  category: string;
  memberCount: number;
  totalExpenses: number;
  totalExpensesByCurrency?: CurrencyAmount[];
  expenseCount: number;
  userBalance: number;
  userBalancesByCurrency?: CurrencyAmount[];
}

export interface GroupMember {
  id: string;
  userId: string | null;
  displayName: string;
  email: string | null;
  role: string;
  isOffline: boolean;
  balance: number;
}

export interface GroupDetail {
  id: string;
  name: string;
  currencyCode: string;
  category: string;
  inviteCode: string | null;
  inviteMaxUses: number | null;
  inviteUseCount: number;
  inviteExpiresAt: string | null;
  totalExpenses?: number;
  totalExpensesByCurrency?: CurrencyAmount[];
  userBalance?: number;
  balancesByCurrency?: CurrencyAmount[];
}

export interface GroupDetailResult {
  group: GroupDetail;
  members: GroupMember[];
  currentMemberId: string;
}

export interface ExpenseRow {
  id: string;
  description: string;
  amount: number;
  /** The currency the expense was recorded in; absent means the group currency. */
  currencyCode?: string;
  splitType: string;
  createdAt: string;
  paidBy: { memberId: string; displayName: string; amount: number }[];
  splits: { memberId: string; displayName: string; amount: number; extraAmount: number }[];
}

/** What the API returns after saving an expense: its row, without who paid or the split. */
export type SavedExpense = Omit<ExpenseRow, "paidBy" | "splits">;

/** An expense a group repeats. The wire also sends its schedule and split. */
export interface RecurringConfig {
  id: string;
  name: string;
  /** In the group currency: it has none of its own. */
  amount: number;
  frequency: string;
  /** A member id, not a user id. */
  payerId: string;
  isActive: boolean;
}

export interface MemberBreakdown {
  memberId: string;
  displayName: string;
  isOffline: boolean;
  totalPaid: number;
  totalOwed: number;
  balance: number;
}

export interface SimplifiedDebt {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amount: number;
}

export interface SimplifiedDebtByCurrency {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  currency: string;
  amountMinor: number;
}

export interface MemberCurrencyBalance {
  memberId: string;
  currency: string;
  amountMinor: number;
}

export interface BalancesData {
  currentMemberId: string;
  currencyCode: string;
  totalExpenses: number;
  expenses: ExpenseRow[];
  memberBreakdown: MemberBreakdown[];
  simplifiedDebts: SimplifiedDebt[];
  settlements: SettlementRow[];
  balancesByCurrency?: MemberCurrencyBalance[];
  simplifiedDebtsByCurrency?: SimplifiedDebtByCurrency[];
}

export interface PaymentRow {
  id: string;
  amount: number;
  method: string;
  status: string;
  submittedBy: string;
  submitterName: string;
  note: string | null;
  createdAt: string;
}

export interface SettlementRow {
  id: string;
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  originalAmount: number;
  remainingAmount: number;
  status: string;
  /** Currency of the debt; null or absent means the group currency. */
  fromCurrency?: string | null;
  payments: PaymentRow[];
}

/** Record a payment against a debt: creates the settlement, then the payment. */
export interface SettleDebtInput {
  groupId: string;
  debtorId: string;
  creditorId: string;
  /** Full debt amount (used to open the settlement), in the debt currency. */
  debtAmount: number;
  /** Amount actually paid now (≤ debtAmount, partial allowed), in the debt currency. */
  payAmount: number;
  /** The debt's currency; a legacy settlement without one uses the group currency. */
  fromCurrency: string;
  method: string;
  note?: string;
}

export type SplitType = "even" | "amounts" | "extras";

export interface CreateExpenseInput {
  groupId: string;
  description: string;
  amount: number;
  currencyCode?: string;
  splitType?: SplitType;
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number; extraAmount?: number }[];
}

export interface UpdateExpenseInput extends CreateExpenseInput {
  expenseId: string;
}

export interface CreateGroupInput {
  name: string;
  description?: string;
  currencyCode?: string;
}

/** Renaming a group; the API wants the category along with the name. */
export interface UpdateGroupInput {
  name: string;
  category: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  createdById: string;
  type: string;
}

/** The `{ data, error }` envelope every rakoi API route returns. */
export interface ApiEnvelope<T> {
  data: T | null;
  error: { message: string; code?: string } | null;
}
