import { Effect } from "effect";
import { AppError, Errors } from "@/lib/server/errors";

export async function runUseCase<T, E extends { readonly _tag: string }>(
  program: Effect.Effect<T, E, never>,
): Promise<T> {
  return Effect.runPromise(program.pipe(Effect.mapError(toAppError)));
}

function toAppError(e: { readonly _tag: string }): AppError {
  switch (e._tag) {
    // --- not found ---
    case "PaymentNotFound":
      return Errors.notFound("Payment");
    case "SettlementNotFound":
      return Errors.notFound("Settlement");
    case "ConfigNotFound":
      return Errors.notFound("Recurring config");
    case "GroupNotFound":
      return Errors.notFound("Group");
    case "ExpenseNotFound":
      return Errors.notFound("Expense");
    case "MemberNotFound":
      return Errors.notFound("Member");
    case "InviteNotFound":
      return Errors.notFound("Invite");
    // --- forbidden ---
    case "NotMember":
      return Errors.forbidden("Not a member of this group");
    case "NotCreditor":
      return Errors.forbidden("Only the creditor can perform this action");
    case "NotDebtor":
      return Errors.forbidden("Only the debtor can perform this action");
    case "NotAdmin":
      return Errors.forbidden("Only admins can perform this action");
    case "NotParty":
      return Errors.forbidden("You are not a party to this settlement");
    case "NotExpenseOwner":
      return Errors.forbidden("Only the creator or an admin can delete this expense");
    // --- validation ---
    case "PaymentNotSubmitted":
      return Errors.validation("Only submitted payments can be acted on");
    case "ConfigInactive":
      return Errors.validation("This recurring payment is paused");
    case "SelfSettlement":
      return Errors.validation("Cannot settle with yourself");
    case "AlreadyMember":
      return Errors.validation("You are already a member of this group");
    case "PayerNotMember":
      return Errors.validation("Payer must be an active group member");
    case "InvalidPayers":
      return Errors.validation("Invalid payer configuration");
    case "InvalidSplits":
      return Errors.validation("Invalid split configuration");
    case "InvalidExtras":
      return Errors.validation("Extras exceed total amount");
    // --- conflict ---
    case "SettlementOverpaid":
      return Errors.validation("Payment exceeds remaining settlement amount");
    case "AlreadySettled":
      return Errors.conflict("Settlement is already fully paid");
    case "InternalError":
    default:
      return Errors.internal();
  }
}
