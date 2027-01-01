import { CURRENCY_EXPONENT, type CurrencyCode } from "@rakoi/domain/money";

/**
 * The single money formatter for the whole app (web + mobile). `Intl` already
 * knows each currency's fraction digits, so we don't reimplement the exponent;
 * the `/ 10 ** exp` is display-only and the resulting float never re-enters the
 * domain or DB (doc 02).
 */
export function formatMoney(amountMinor: number, currency: CurrencyCode, locale: string): string {
  const exp = CURRENCY_EXPONENT[currency];
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    amountMinor / 10 ** exp,
  );
}

/** Raised when user input can't be parsed into valid minor units. */
export class MoneyParseError extends Error {
  readonly _tag = "MoneyParseError" as const;
  constructor(message: string) {
    super(message);
    this.name = "MoneyParseError";
  }
}

/**
 * Parse a user-typed amount into integer minor units for the given currency.
 * String-based (never `parseFloat`) so invalid precision is rejected and no
 * float ever touches the path (doc 02):
 * - "12.50" + PEN → 1250 · "1200" + JPY → 1200
 * - "12.5"  + JPY → MoneyParseError (JPY admits no decimals)
 * - "12.505"+ PEN → MoneyParseError (more decimals than the exponent)
 * A locale comma is accepted as the decimal separator ("12,50" → 1250).
 */
export function parseMoneyInput(raw: string, currency: CurrencyCode): number {
  const exp = CURRENCY_EXPONENT[currency];
  const normalized = raw.trim().replace(",", ".");

  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new MoneyParseError(`Invalid amount "${raw}" for ${currency}`);
  }

  const [intPart, decPart = ""] = normalized.split(".");
  if (decPart.length > exp) {
    throw new MoneyParseError(`Too many decimals for ${currency}: "${raw}" (max ${exp})`);
  }

  const minor = Number(intPart) * 10 ** exp + Number(decPart.padEnd(exp, "0") || "0");
  if (!Number.isSafeInteger(minor)) {
    throw new MoneyParseError(`Amount out of safe range: "${raw}"`);
  }
  return minor;
}
