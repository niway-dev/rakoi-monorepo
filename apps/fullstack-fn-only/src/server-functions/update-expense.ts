import { createServerFn } from "@tanstack/react-start";
import { eq, sql } from "drizzle-orm";
import { createDatabaseClient } from "@raiko/infra-db/client";
import {
  groupMemberTable,
  expenseTable,
  expensePayerTable,
  expenseSplitTable,
} from "@raiko/infra-db/schemas";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type UpdateExpenseInput = {
  expenseId: string;
  groupId: string;
  description: string;
  amount: number; // in smallest unit (centimos)
  payers: { userId: string; amount: number }[];
  splits?: { userId: string; amount: number }[];
};

export const updateExpense = createServerFn({ method: "POST" })
  .inputValidator((input: UpdateExpenseInput) => {
    if (!input.expenseId) throw new Error("Expense ID is required");
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.description || input.description.trim().length === 0)
      throw new Error("Description is required");
    if (input.description.length > 500)
      throw new Error("Description must be 500 characters or less");
    if (!input.amount || input.amount <= 0) throw new Error("Amount must be greater than 0");
    if (!input.payers || input.payers.length === 0)
      throw new Error("At least one payer is required");

    const payerTotal = input.payers.reduce((sum, p) => sum + p.amount, 0);
    if (payerTotal !== input.amount)
      throw new Error("Payer amounts must equal the total expense amount");

    if (input.splits) {
      if (input.splits.length === 0) throw new Error("At least one split member is required");
      const splitTotal = input.splits.reduce((sum, s) => sum + s.amount, 0);
      if (splitTotal !== input.amount)
        throw new Error("Split amounts must equal the total expense amount");
    }

    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const { expenseId, groupId, description, amount, payers, splits } = ctx.data;

    // Verify user is active member
    const [membership] = await db
      .select()
      .from(groupMemberTable)
      .where(
        sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.userId} = ${userId} AND ${groupMemberTable.leftAt} IS NULL`,
      )
      .limit(1);

    if (!membership) {
      return { data: null, error: { message: "Not a member of this group" } };
    }

    // Verify expense exists and belongs to this group
    const [existingExpense] = await db
      .select()
      .from(expenseTable)
      .where(sql`${expenseTable.id} = ${expenseId} AND ${expenseTable.groupId} = ${groupId}`)
      .limit(1);

    if (!existingExpense) {
      return { data: null, error: { message: "Expense not found" } };
    }

    // Get all active members
    const activeMembers = await db
      .select({ userId: groupMemberTable.userId })
      .from(groupMemberTable)
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);

    if (activeMembers.length === 0) {
      return { data: null, error: { message: "No active members in group" } };
    }

    // Validate custom splits reference active members
    if (splits) {
      const activeMemberIds = new Set(activeMembers.map((m) => m.userId));
      const invalidUsers = splits.filter((s) => !activeMemberIds.has(s.userId));
      if (invalidUsers.length > 0) {
        return { data: null, error: { message: "Split includes non-active members" } };
      }
    }

    // Update expense row
    const [updatedExpense] = await db
      .update(expenseTable)
      .set({ description: description.trim(), amount })
      .where(eq(expenseTable.id, expenseId))
      .returning();

    // Delete existing payers and insert new ones
    await db.delete(expensePayerTable).where(eq(expensePayerTable.expenseId, expenseId));
    await db.insert(expensePayerTable).values(
      payers.map((p) => ({
        expenseId,
        userId: p.userId,
        amount: p.amount,
      })),
    );

    // Delete existing splits and insert new ones
    await db.delete(expenseSplitTable).where(eq(expenseSplitTable.expenseId, expenseId));
    if (splits) {
      await db.insert(expenseSplitTable).values(
        splits.map((s) => ({
          expenseId,
          userId: s.userId,
          amount: s.amount,
        })),
      );
    } else {
      // Default: equal split among all active members
      const memberCount = activeMembers.length;
      const baseShare = Math.floor(amount / memberCount);
      const remainder = amount - baseShare * memberCount;
      await db.insert(expenseSplitTable).values(
        activeMembers.map((member, index) => ({
          expenseId,
          userId: member.userId,
          amount: baseShare + (index < remainder ? 1 : 0),
        })),
      );
    }

    return { data: updatedExpense, error: null };
  });
