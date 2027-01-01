import { Data } from "effect";

export class ExpenseNotFound extends Data.TaggedError("ExpenseNotFound")<{}> {}
export class NotExpenseOwner extends Data.TaggedError("NotExpenseOwner")<{}> {}
export class InvalidPayers extends Data.TaggedError("InvalidPayers")<{ reason: string }> {}
export class InvalidSplits extends Data.TaggedError("InvalidSplits")<{ reason: string }> {}
export class InvalidExtras extends Data.TaggedError("InvalidExtras")<{}> {}
export class CurrencyLockedBySettlements extends Data.TaggedError(
  "CurrencyLockedBySettlements",
)<{}> {}
export class CurrencyChangedConcurrently extends Data.TaggedError(
  "CurrencyChangedConcurrently",
)<{}> {}
