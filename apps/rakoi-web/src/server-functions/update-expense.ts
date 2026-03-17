import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, ExpenseRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type UpdateExpenseInput = {
  expenseId: string;
  groupId: string;
  description: string;
  amount: number; // in smallest unit (centimos)
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number }[];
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
    const memberRepo = new GroupMemberRepository(db);
    const expenseRepo = new ExpenseRepository(db);

    const { expenseId, groupId, description, amount, payers, splits } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { message: "Not a member of this group" } };
    }

    const existingExpense = await expenseRepo.findByIdAndGroup(expenseId, groupId);
    if (!existingExpense) {
      return { data: null, error: { message: "Expense not found" } };
    }

    const activeMembers = await memberRepo.getActiveMembers(groupId);
    if (activeMembers.length === 0) {
      return { data: null, error: { message: "No active members in group" } };
    }

    // Validate custom splits reference active members
    if (splits) {
      const activeMemberIds = new Set(activeMembers.map((m) => m.memberId));
      const invalidMembers = splits.filter((s) => !activeMemberIds.has(s.memberId));
      if (invalidMembers.length > 0) {
        return { data: null, error: { message: "Split includes non-active members" } };
      }
    }

    // Compute equal splits if none provided
    let resolvedSplits: { memberId: string; amount: number }[];
    if (splits) {
      resolvedSplits = splits;
    } else {
      const memberCount = activeMembers.length;
      const baseShare = Math.floor(amount / memberCount);
      const remainder = amount - baseShare * memberCount;
      resolvedSplits = activeMembers.map((member, index) => ({
        memberId: member.memberId,
        amount: baseShare + (index < remainder ? 1 : 0),
      }));
    }

    const updatedExpense = await expenseRepo.update({
      expenseId,
      description: description.trim(),
      amount,
      payers,
      splits: resolvedSplits,
    });

    return { data: updatedExpense, error: null };
  });
