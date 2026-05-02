import { Effect } from "effect";
import { AppError, Errors } from "@/lib/server/errors";

export async function runUseCase<T, E extends { readonly _tag: string }>(
  program: Effect.Effect<T, E, never>,
): Promise<T> {
  return Effect.runPromise(program.pipe(Effect.mapError(toAppError)));
}

function toAppError(e: { readonly _tag: string }): AppError {
  switch (e._tag) {
    case "PaymentNotFound":
      return Errors.notFound("Payment");
    case "SettlementNotFound":
      return Errors.notFound("Settlement");
    case "ConfigNotFound":
      return Errors.notFound("Recurring config");
    case "NotMember":
      return Errors.forbidden("Not a member of this group");
    case "NotCreditor":
      return Errors.forbidden("Only the creditor can perform this action");
    case "NotDebtor":
      return Errors.forbidden("Only the debtor can perform this action");
    case "PaymentNotSubmitted":
      return Errors.validation("Only submitted payments can be acted on");
    case "SettlementOverpaid":
      return Errors.conflict("Payment exceeds remaining settlement amount");
    case "ConfigInactive":
      return Errors.validation("This recurring payment is paused");
    case "InternalError":
    default:
      return Errors.internal();
  }
}
