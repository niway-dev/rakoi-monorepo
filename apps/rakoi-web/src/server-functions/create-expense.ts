import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
} from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type CreateExpenseInput = {
  groupId: string;
  description: string;
  amount: number; // in smallest unit (centimos)
  payers: { userId: string; amount: number }[];
  splits?: { userId: string; amount: number }[];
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
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);
    const expenseRepo = new ExpenseRepository(db);

    const { groupId, description, amount, payers, splits, imageUrl } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { message: "Not a member of this group" } };
    }

    const group = await groupRepo.findById(groupId);
    if (!group) {
      return { data: null, error: { message: "Group not found" } };
    }

    const activeMembers = await memberRepo.getActiveMembers(groupId);
    if (activeMembers.length === 0) {
      return { data: null, error: { message: "No active members in group" } };
    }

    const activeMemberIds = new Set(activeMembers.map((m) => m.userId));

    // Validate payers reference active members
    const invalidPayers = payers.filter((p) => !activeMemberIds.has(p.userId));
    if (invalidPayers.length > 0) {
      return { data: null, error: { message: "Payers include non-active members" } };
    }

    // Validate custom splits reference active members
    if (splits) {
      const invalidUsers = splits.filter((s) => !activeMemberIds.has(s.userId));
      if (invalidUsers.length > 0) {
        return { data: null, error: { message: "Split includes non-active members" } };
      }
    }

    // Compute equal splits if none provided
    let resolvedSplits: { userId: string; amount: number }[];
    if (splits) {
      resolvedSplits = splits;
    } else {
      const memberCount = activeMembers.length;
      const baseShare = Math.floor(amount / memberCount);
      const remainder = amount - baseShare * memberCount;
      resolvedSplits = activeMembers.map((member, index) => ({
        userId: member.userId,
        amount: baseShare + (index < remainder ? 1 : 0),
      }));
    }

    const expense = await expenseRepo.create({
      groupId,
      description: description.trim(),
      amount,
      currencyCode: group.currencyCode,
      imageUrl: imageUrl || null,
      createdById: userId,
      payers,
      splits: resolvedSplits,
    });

    return { data: expense, error: null };
  });
