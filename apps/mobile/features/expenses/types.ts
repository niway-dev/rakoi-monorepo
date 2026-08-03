/**
 * Wire types for the expense/group slice, mirroring `@rakoi/api-contract`
 * (groups.contract.ts). Kept local for now so the mobile PR is self-contained;
 * a follow-up can derive these from the contract to drop the duplication.
 * Amounts are always integer céntimos.
 */

export interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  category: string;
  memberCount: number;
  totalExpenses: number;
  expenseCount: number;
  userBalance: number;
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
  splitType: string;
  createdAt: string;
  paidBy: { memberId: string; displayName: string; amount: number }[];
  splits: { memberId: string; displayName: string; amount: number; extraAmount: number }[];
}

export interface BalancesData {
  currentMemberId: string;
  currencyCode: string;
  totalExpenses: number;
  expenses: ExpenseRow[];
}

export type SplitType = "even" | "amounts" | "extras";

export interface CreateExpenseInput {
  groupId: string;
  description: string;
  amount: number;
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
