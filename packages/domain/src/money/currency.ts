/**
 * Supported currencies (D13: closed enum) and their minor-unit exponent
 * (doc 02). The exponent is a property of the currency, never a global constant.
 * Adding a currency = add it here + to CURRENCY_EXPONENT (verified vs ISO 4217),
 * confirm rate coverage (doc 06), and add formatting/parsing tests.
 */
export const SUPPORTED_CURRENCIES = [
  "PEN",
  "USD",
  "EUR",
  "JPY",
  "MXN",
  "COP",
  "CLP",
  "BRL",
  "ARS",
  "GBP",
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

/**
 * Minor-unit exponent per currency (ISO 4217). `1200` means 12.00 at exp 2,
 * but 1,200 at exp 0. ⚠️ CLP is exp 0 (common trap) — verify each new currency
 * against the ISO table.
 */
export const CURRENCY_EXPONENT: Record<CurrencyCode, 0 | 2 | 3> = {
  PEN: 2,
  USD: 2,
  EUR: 2,
  JPY: 0,
  MXN: 2,
  COP: 2,
  CLP: 0,
  BRL: 2,
  ARS: 2,
  GBP: 2,
};

export function isSupportedCurrency(value: string): value is CurrencyCode {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
}

/** Largest value a PostgreSQL 32-bit integer column holds, in minor units. */
export const MAX_MINOR_AMOUNT = 2_147_483_647;
