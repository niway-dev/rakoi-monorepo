import type { Expense } from "../types/entities";

export interface IExpenseRepository {
  create(data: {
    groupId: string;
    description: string;
    amount: number;
    currencyCode: string;
    imageUrl: string | null;
    createdById: string;
    payers: { userId: string; amount: number }[];
    splits: { userId: string; amount: number }[];
  }): Promise<Expense>;
  update(data: {
    expenseId: string;
    description: string;
    amount: number;
    payers: { userId: string; amount: number }[];
    splits: { userId: string; amount: number }[];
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
      createdAt: Date;
    }[]
  >;
  getPayersForExpense(
    expenseId: string,
  ): Promise<{ userId: string; name: string; amount: number }[]>;
  getSplitsForExpense(
    expenseId: string,
  ): Promise<{ userId: string; name: string; amount: number }[]>;
  getPayerNamesForExpense(expenseId: string): Promise<string[]>;
  getStats(groupId: string): Promise<{ totalExpenses: number; expenseCount: number }>;
}
