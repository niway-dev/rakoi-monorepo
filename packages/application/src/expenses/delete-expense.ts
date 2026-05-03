import { Effect } from "effect";
import { MemberRepo, ExpenseRepo } from "../services";
import { NotMember, ExpenseNotFound, NotExpenseOwner, InternalError } from "../errors";

export const deleteExpense = (
  expenseId: string,
  groupId: string,
  userId: string,
): Effect.Effect<
  { deleted: true },
  NotMember | ExpenseNotFound | NotExpenseOwner | InternalError,
  MemberRepo | ExpenseRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const expenseRepo = yield* ExpenseRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, userId),
      catch: () => new InternalError({ operation: "deleteExpense" }),
    });
    if (!membership) yield* Effect.fail(new NotMember());

    const expense = yield* Effect.tryPromise({
      try: () => expenseRepo.findByIdAndGroup(expenseId, groupId),
      catch: () => new InternalError({ operation: "deleteExpense" }),
    });
    if (!expense) yield* Effect.fail(new ExpenseNotFound());

    const isCreator = expense!.createdById === userId;
    const isAdmin = membership!.role === "admin";
    if (!isCreator && !isAdmin) {
      yield* Effect.fail(new NotExpenseOwner());
    }

    yield* Effect.tryPromise({
      try: () => expenseRepo.delete(expenseId),
      catch: () => new InternalError({ operation: "deleteExpense" }),
    });

    return { deleted: true as const };
  });
