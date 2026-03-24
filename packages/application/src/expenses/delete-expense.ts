import type { IGroupMemberRepository, IExpenseRepository } from "@rakoi/domain/repositories";
import type { Result } from "@rakoi/domain/types";

export type DeleteExpenseError =
  | { code: "NOT_MEMBER"; message: string }
  | { code: "EXPENSE_NOT_FOUND"; message: string }
  | { code: "FORBIDDEN"; message: string }
  | { code: "INTERNAL_ERROR"; message: string };

export async function deleteExpense(
  repos: {
    memberRepo: IGroupMemberRepository;
    expenseRepo: IExpenseRepository;
  },
  data: { expenseId: string; groupId: string },
  userId: string,
): Promise<Result<{ deleted: true }, DeleteExpenseError>> {
  const { expenseId, groupId } = data;

  try {
    const membership = await repos.memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { code: "NOT_MEMBER", message: "Not a member of this group" } };
    }

    const expense = await repos.expenseRepo.findByIdAndGroup(expenseId, groupId);
    if (!expense) {
      return { data: null, error: { code: "EXPENSE_NOT_FOUND", message: "Expense not found" } };
    }

    const isCreator = expense.createdById === userId;
    const isAdmin = membership.role === "admin";
    if (!isCreator && !isAdmin) {
      return {
        data: null,
        error: {
          code: "FORBIDDEN",
          message: "Only the creator or an admin can delete this expense",
        },
      };
    }

    await repos.expenseRepo.delete(expenseId);

    return { data: { deleted: true }, error: null };
  } catch (error) {
    console.error(
      JSON.stringify({
        fn: "useCase:deleteExpense",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }),
    );
    return {
      data: null,
      error: { code: "INTERNAL_ERROR", message: "Failed to delete expense" },
    };
  }
}
