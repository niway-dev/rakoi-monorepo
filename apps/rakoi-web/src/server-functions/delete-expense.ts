import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, ExpenseRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const deleteExpense = createServerFn({ method: "POST" })
  .inputValidator((input: { expenseId: string; groupId: string }) => {
    if (!input.expenseId) throw new Error("Expense ID is required");
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);
    const expenseRepo = new ExpenseRepository(db);

    const { expenseId, groupId } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (!membership) {
      return { data: null, error: { message: "Not a member of this group" } };
    }

    const expense = await expenseRepo.findByIdAndGroup(expenseId, groupId);
    if (!expense) {
      return { data: null, error: { message: "Expense not found" } };
    }

    // Only creator or admin can delete
    const isCreator = expense.createdById === session.user.id;
    const isAdmin = membership.role === "admin";
    if (!isCreator && !isAdmin) {
      return {
        data: null,
        error: { message: "Only the creator or an admin can delete this expense" },
      };
    }

    await expenseRepo.delete(expenseId);

    return { data: { deleted: true }, error: null };
  });
