import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, ExpenseRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";
import { deleteExpense as deleteExpenseUseCase } from "@rakoi/application/expenses";

export const deleteExpense = createServerFn({ method: "POST" })
  .inputValidator((input: { expenseId: string; groupId: string }) => {
    if (!input.expenseId) throw new Error("Expense ID is required");
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(
    withErrorHandling("deleteExpense", async (ctx) => {
      const session = await requireAuth();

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
        switch (result.error.code) {
          case "NOT_MEMBER":
            throw Errors.forbidden("Not a member of this group");
          case "EXPENSE_NOT_FOUND":
            throw Errors.notFound("Expense");
          case "FORBIDDEN":
            throw Errors.forbidden("Only the creator or an admin can delete this expense");
          default:
            throw Errors.internal(result.error.message);
        }
      }

      return result.data;
    }),
  );
