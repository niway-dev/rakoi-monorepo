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
  update(data: {
    expenseId: string;
    description: string;
    amount: number;
    splitType: string;
    payers: { memberId: string; amount: number }[];
    splits: { memberId: string; amount: number; extraAmount?: number }[];
  }): Promise<Expense>;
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
