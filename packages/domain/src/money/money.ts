import type { CurrencyCode } from "./currency";
import { CurrencyMismatchError } from "./errors";

/**
 * A monetary amount in integer minor units (doc 02). Negatives are allowed for
 * ledger contexts; `Expense` forbids them at its own boundary. The exponent
 * lives with the currency (see `CURRENCY_EXPONENT`), never here.
 */
export interface Money {
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
}

/** Construct a Money, enforcing the integer invariant at the boundary. */
export function money(amountMinor: number, currency: CurrencyCode): Money {
  if (!Number.isInteger(amountMinor)) {
    throw new RangeError(`Money.amountMinor must be an integer, got ${amountMinor}`);
  }
  return { amountMinor, currency };
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new CurrencyMismatchError(a.currency, b.currency);
  }
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function sub(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

export function negate(a: Money): Money {
  return money(-a.amountMinor, a.currency);
}

export function isZero(a: Money): boolean {
  return a.amountMinor === 0;
}

/** -1 | 0 | 1 comparison within the same currency (throws on mismatch). */
export function compare(a: Money, b: Money): -1 | 0 | 1 {
  assertSameCurrency(a, b);
  return Math.sign(a.amountMinor - b.amountMinor) as -1 | 0 | 1;
}

/** Value equality (same currency AND same amount) — never throws. */
export function equals(a: Money, b: Money): boolean {
  return a.currency === b.currency && a.amountMinor === b.amountMinor;
}
