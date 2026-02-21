import { createServerFn } from "@tanstack/react-start";
import { eq, sql } from "drizzle-orm";
import { createDatabaseClient } from "@raiko/infra-db/client";
import {
  groupTable,
  groupMemberTable,
  expenseTable,
  expensePayerTable,
  expenseSplitTable,
} from "@raiko/infra-db/schemas";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type CreateExpenseInput = {
  groupId: string;
  description: string;
  amount: number; // in smallest unit (centimos)
  payers: { userId: string; amount: number }[];
  imageUrl?: string;
};

export const createExpense = createServerFn({ method: "POST" })
  .inputValidator((input: CreateExpenseInput) => {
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

    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const { groupId, description, amount, payers, imageUrl } = ctx.data;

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

    // Get group currency
    const [group] = await db.select().from(groupTable).where(eq(groupTable.id, groupId)).limit(1);
    if (!group) {
      return { data: null, error: { message: "Group not found" } };
    }

    // Get all active members for equal split
    const activeMembers = await db
      .select({ userId: groupMemberTable.userId })
      .from(groupMemberTable)
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);

    if (activeMembers.length === 0) {
      return { data: null, error: { message: "No active members in group" } };
    }

    // Calculate equal split
    const memberCount = activeMembers.length;
    const baseShare = Math.floor(amount / memberCount);
    const remainder = amount - baseShare * memberCount;

    // Create expense
    const [expense] = await db
      .insert(expenseTable)
      .values({
        groupId,
        description: description.trim(),
        amount,
        currencyCode: group.currencyCode,
        imageUrl: imageUrl || null,
        createdById: userId,
      })
      .returning();

    // Create payer records
    await db.insert(expensePayerTable).values(
      payers.map((p) => ({
        expenseId: expense!.id,
        userId: p.userId,
        amount: p.amount,
      })),
    );

    // Create split records (equal split, distribute remainder to first N members)
    await db.insert(expenseSplitTable).values(
      activeMembers.map((member, index) => ({
        expenseId: expense!.id,
        userId: member.userId,
        amount: baseShare + (index < remainder ? 1 : 0),
      })),
    );

    return { data: expense, error: null };
  });
