import type { CurrencyCode } from "./currency";

/**
 * Thrown when two `Money` values of different currencies are combined — the
 * motor never converts (D1). Carries a `_tag` so it slots into an Effect
 * `Data.TaggedError` catch later without changing call sites; kept a plain
 * class here so `domain` stays dependency-free (no Effect import).
 */
export class CurrencyMismatchError extends Error {
  readonly _tag = "CurrencyMismatchError" as const;

  constructor(
    readonly left: CurrencyCode,
    readonly right: CurrencyCode,
  ) {
    super(`Currency mismatch: cannot combine ${left} with ${right}`);
    this.name = "CurrencyMismatchError";
  }
}
