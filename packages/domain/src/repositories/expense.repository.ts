import type { Expense } from "../types/entities";

export interface IExpenseRepository {
  create(data: {
    groupId: string;
    description: string;
    amount: number;
    currencyCode: string;
    splitType: string;
    imageUrl: string | null;
    createdById: string;
    payers: { memberId: string; amount: number }[];
    splits: { memberId: string; amount: number; extraAmount?: number }[];
  }): Promise<Expense>;
  /**
   * Updates the expense and replaces its payers and splits. When `currencyGuard`
   * is set, the expense UPDATE is conditional on the stored row still having
   * `expectedCurrencyCode` and no blocking payment existing for it; nothing else
   * is written if the guard rejects the change.
   */
  update(data: {
    expenseId: string;
    description: string;
    amount: number;
    currencyCode: string;
    splitType: string;
    payers: { memberId: string; amount: number }[];
    splits: { memberId: string; amount: number; extraAmount?: number }[];
    currencyGuard?: {
      expectedCurrencyCode: string;
      groupId: string;
      createdAfter: Date;
    };
  }): Promise<UpdateExpenseResult>;
  /**
   * True when a payment in `currencyCode` (settlement currency coalesced to the
   * group's) that is confirmed or submitted, not deleted, and neither is its
   * settlement, was created on or after `createdAfter`.
   */
  hasBlockingPaymentForCurrencyChange(data: {
    groupId: string;
    currencyCode: string;
    createdAfter: Date;
  }): Promise<boolean>;
  findByIdAndGroup(expenseId: string, groupId: string): Promise<Expense | null>;
  findByGroupId(
    groupId: string,
    opts?: { limit?: number; orderDesc?: boolean },
  ): Promise<
    {
      id: string;
      description: string;
      amount: number;
      currencyCode: string;
      splitType: string;
      createdAt: Date;
    }[]
  >;
  getPayersForExpense(
    expenseId: string,
  ): Promise<{ memberId: string; displayName: string; amount: number }[]>;
  getSplitsForExpense(
    expenseId: string,
  ): Promise<{ memberId: string; displayName: string; amount: number; extraAmount: number }[]>;
  getPayersForExpenses(
    expenseIds: string[],
  ): Promise<{ expenseId: string; memberId: string; displayName: string; amount: number }[]>;
  getSplitsForExpenses(expenseIds: string[]): Promise<
    {
      expenseId: string;
      memberId: string;
      displayName: string;
      amount: number;
      extraAmount: number;
    }[]
  >;
  getPayerNamesForExpense(expenseId: string): Promise<string[]>;
  getStats(groupId: string): Promise<{
    totalExpenses: number;
    expenseCount: number;
    totalsByCurrency: { currency: string; amountMinor: number }[];
  }>;
  getStatsByGroupIds(groupIds: string[]): Promise<
    Record<
      string,
      {
        totalExpenses: number;
        expenseCount: number;
        totalsByCurrency: { currency: string; amountMinor: number }[];
      }
    >
  >;
  delete(expenseId: string): Promise<void>;
}

export type UpdateExpenseResult =
  | { status: "updated"; expense: Expense }
  | { status: "currencyLocked" }
  | { status: "currencyConflict" };
