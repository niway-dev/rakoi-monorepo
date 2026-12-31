import { CURRENCY_EXPONENT } from "@rakoi/domain/money";
import type { CurrencyCode } from "@rakoi/domain/money";

/** Symbols of the currencies the API supports. Hermes has no currency data of its own. */
const SYMBOLS: Record<CurrencyCode, string> = {
  PEN: "S/",
  USD: "US$",
  EUR: "€",
  JPY: "¥",
  MXN: "MX$",
  COP: "COL$",
  CLP: "CLP$",
  BRL: "R$",
  ARS: "AR$",
  GBP: "£",
};

/** The symbol of a currency, or an empty string when the app does not know it. */
export function currencySymbol(currencyCode: string): string {
  return SYMBOLS[currencyCode as CurrencyCode] ?? "";
}

/** Minor-unit exponent of a currency; two decimals for unknown currencies. */
export function currencyExponent(currencyCode: string): number {
  return CURRENCY_EXPONENT[currencyCode as CurrencyCode] ?? 2;
}

/** Placeholder of an amount field: no decimals for currencies like JPY or CLP. */
export function amountPlaceholder(decimalPlaces = 2): string {
  return decimalPlaces > 0 ? `0.${"0".repeat(decimalPlaces)}` : "0";
}

/** Split a céntimos amount into its symbol and its grouped figure ("S/", "1,522.00"). */
export function splitAmount(
  amount: number,
  currencyCode: string,
): { symbol: string; value: string } {
  const symbol = SYMBOLS[currencyCode as CurrencyCode];
  const exponent = CURRENCY_EXPONENT[currencyCode as CurrencyCode];
  if (!symbol || exponent === undefined) return { symbol: "", value: `${amount}` };
  const [intPart, decPart] = (amount / 10 ** exponent).toFixed(exponent).split(".");
  const grouped = intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return { symbol, value: decPart === undefined ? grouped : `${grouped}.${decPart}` };
}

/**
 * Format a céntimos (integer minor-unit) amount to a display string with symbol
 * and thousands separators, e.g. formatAmount(1000025, "PEN") → "S/ 10,000.25".
 * The mobile design leaves a space after the symbol; the web does not.
 */
export function formatAmount(amount: number, currencyCode: string): string {
  const { symbol, value } = splitAmount(amount, currencyCode);
  return symbol ? `${symbol} ${value}` : value;
}

/** Whether a figure reaches the waves of the number card. */
export function isLongFigure(value: string): boolean {
  return value.length > 6;
}

/** Font size that keeps a figure on one line of the number card. */
export function amountFontSize(value: string): number {
  if (value.length <= 6) return 58;
  if (value.length <= 8) return 52;
  if (value.length <= 10) return 44;
  return 36;
}

/** Drops thousands separators and leaves a dot as the decimal separator. */
function plainAmount(input: string): string {
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(input)) return input.replace(/,/g, "");
  if (/^\d{1,3}(\.\d{3})+,\d*$/.test(input)) return input.replace(/\./g, "").replace(",", ".");
  return input.replace(/,/g, ".");
}

/**
 * What an amount field keeps of the typed text. Spanish keyboards have a comma
 * as their decimal key, so it becomes the dot the app shows. Currencies with
 * no minor units keep only digits, so a grouped "1.200" stays 1200.
 */
export function typedAmount(text: string, decimalPlaces = 2): string {
  if (decimalPlaces <= 0) return text.replace(/[^0-9]/g, "");
  const [whole, ...decimals] = plainAmount(text.replace(/[^0-9.,]/g, "")).split(".");
  return decimals.length === 0 ? whole! : `${whole}.${decimals.join("").slice(0, decimalPlaces)}`;
}

/**
 * Parse a user-typed decimal string ("12.5", "12,5", "1,000.25") into integer céntimos.
 * Returns null when the input isn't a valid non-negative amount, so callers can
 * show a validation error instead of persisting garbage.
 */
export function parseAmountToCents(input: string, decimalPlaces = 2): number | null {
  const cleaned = plainAmount(input.trim());
  if (cleaned === "" || !/^\d*\.?\d*$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 10 ** decimalPlaces);
}

/** Céntimos → editable decimal string for prefilling the amount input. */
export function centsToInput(amount: number, decimalPlaces = 2): string {
  return (amount / 10 ** decimalPlaces).toFixed(decimalPlaces);
}

/**
 * Format a net balance with a sign prefix . Zero has no sign;
 * positive gets '+'; negative uses the unicode minus '−' (U+2212).
 * e.g. formatNet(1250, "PEN") → "+ S/ 12.50", formatNet(-1250, "PEN") → "− S/ 12.50".
 */
export function formatNet(amount: number, currencyCode: string): string {
  if (amount === 0) return formatAmount(0, currencyCode);
  if (amount > 0) return `+ ${formatAmount(amount, currencyCode)}`;
  return `− ${formatAmount(Math.abs(amount), currencyCode)}`;
}
