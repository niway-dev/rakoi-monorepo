import { Effect } from "effect";
import { ORPCError } from "@orpc/server";

export async function runUseCase<T>(
  program: Effect.Effect<T, { _tag: string; [k: string]: unknown }, never>,
): Promise<T> {
  return Effect.runPromise(program.pipe(Effect.mapError(toORPCError)));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toORPCError(e: { _tag: string; [k: string]: unknown }): ORPCError<any, any> {
  switch (e._tag) {
    case "PaymentNotFound":
    case "SettlementNotFound":
    case "ConfigNotFound":
    case "GroupNotFound":
    case "ExpenseNotFound":
    case "MemberNotFound":
    case "InviteNotFound":
      return new ORPCError("NOT_FOUND", { message: "Resource not found" });
    case "NotMember":
    case "NotCreditor":
    case "NotDebtor":
    case "NotAdmin":
    case "NotParty":
    case "NotExpenseOwner":
      return new ORPCError("FORBIDDEN", { message: "Not authorized" });
    case "PaymentNotSubmitted":
    case "ConfigInactive":
    case "SelfSettlement":
    case "AlreadyMember":
    case "PayerNotMember":
    case "InvalidPayers":
    case "InvalidSplits":
    case "InvalidExtras":
    case "SettlementOverpaid":
      return new ORPCError("BAD_REQUEST", { message: e._tag });
    case "AlreadySettled":
      return new ORPCError("CONFLICT", { message: e._tag });
    default:
      return new ORPCError("INTERNAL_SERVER_ERROR", { message: "Unexpected error" });
  }
}
