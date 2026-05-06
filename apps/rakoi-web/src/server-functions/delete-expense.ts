import { createServerFn } from "@tanstack/react-start";
import { Effect, Layer } from "effect";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, ExpenseRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";
import { deleteExpense as deleteExpenseUseCase } from "@rakoi/application/expenses";
import { MemberRepo, ExpenseRepo } from "@rakoi/application/services";
import { NotMember, ExpenseNotFound, NotExpenseOwner } from "@rakoi/application/errors";

const inputSchema = z.object({
  expenseId: z.string().min(1, "Expense ID is required"),
  groupId: z.string().min(1, "Group ID is required"),
});

export const deleteExpense = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("deleteExpense", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);

      const layer = Layer.mergeAll(
        Layer.succeed(MemberRepo, new GroupMemberRepository(db)),
        Layer.succeed(ExpenseRepo, new ExpenseRepository(db)),
      );

      const { expenseId, groupId } = ctx.data;

      try {
        return await Effect.runPromise(
          deleteExpenseUseCase(expenseId, groupId, session.user.id).pipe(Effect.provide(layer)),
        );
      } catch (e) {
        if (e instanceof NotMember) throw Errors.forbidden("Not a member of this group");
        if (e instanceof ExpenseNotFound) throw Errors.notFound("Expense");
        if (e instanceof NotExpenseOwner)
          throw Errors.forbidden("Only the creator or an admin can delete this expense");
        throw e;
      }
    }),
  );
