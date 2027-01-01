import { convertMinor } from "../money/convert";
import type { CurrencyCode } from "../money/currency";

/**
 * Settlement conversion (doc 05). The ONLY place conversion touches the ledger,
 * and only with the user's signature (D5, D9). Lives in the settlement context
 * so nobody converts by accident elsewhere (doc 02 §regla de oro).
 */
export interface CrossConversion {
  amountFromMinor: number;
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  rate: string; // scale-8 decimal string, frozen on the settlement
}

/** Suggested `toCurrency` amount for a cross-currency settlement (D9: the user
 * confirms the final number). */
export function convertForSettlement(input: CrossConversion): number {
  return convertMinor(input.amountFromMinor, input.fromCurrency, input.toCurrency, input.rate);
}

export function isSameCurrency(from: CurrencyCode, to: CurrencyCode): boolean {
  return from === to;
}

export interface CrossSettlementValidation {
  valid: boolean;
  /** What the rate implies for the destination amount. */
  expectedToMinor: number;
  /** amountToMinor − expectedToMinor (0 = exact). */
  difference: number;
}

/**
 * Validate that a signed cross-currency settlement is coherent: the destination
 * amount must be within ±1 minor unit of `convert(amountFrom, rate)` (doc 07).
 * The user may nudge the final amount (their bank/Wise differs from market), so
 * a 1-unit rounding tolerance is allowed; anything larger is rejected.
 */
export function validateCrossSettlement(
  amountFromMinor: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  rate: string,
  amountToMinor: number,
): CrossSettlementValidation {
  const expectedToMinor = convertForSettlement({
    amountFromMinor,
    fromCurrency,
    toCurrency,
    rate,
  });
  const difference = amountToMinor - expectedToMinor;
  return { valid: Math.abs(difference) <= 1, expectedToMinor, difference };
}
