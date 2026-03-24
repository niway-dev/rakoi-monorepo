import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, ExpenseRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";
import { deleteExpense as deleteExpenseUseCase } from "@rakoi/application/expenses";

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

    const result = await deleteExpenseUseCase(
      { memberRepo, expenseRepo },
      { expenseId, groupId },
      session.user.id,
    );

    if (result.error) {
      const code = result.error.code;
      if (code === "NOT_MEMBER") {
        return { data: null, error: { message: "Not a member of this group" } };
      }
      if (code === "EXPENSE_NOT_FOUND") {
        return { data: null, error: { message: "Expense not found" } };
      }
      if (code === "FORBIDDEN") {
        return {
          data: null,
          error: { message: "Only the creator or an admin can delete this expense" },
        };
      }
    }

    return { data: result.data, error: null };
  });
