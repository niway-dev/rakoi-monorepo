import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";

/**
 * Format a céntimos (integer minor-unit) amount to a display string with symbol
 * and thousands separators. Mirrors the web's `lib/format.ts` so both surfaces
 * render money identically. e.g. formatAmount(1000025, "PEN") → "S/10,000.25".
 */
export function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  const [intPart, decPart] = value.split(".");
  const formatted = intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${info.symbol}${formatted}${decPart !== undefined ? `.${decPart}` : ""}`;
}

/**
 * Parse a user-typed decimal string ("12.5", "1,000.25") into integer céntimos.
 * Returns null when the input isn't a valid non-negative amount, so callers can
 * show a validation error instead of persisting garbage.
 */
export function parseAmountToCents(input: string, decimalPlaces = 2): number | null {
  const cleaned = input.replace(/,/g, "").trim();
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
 * Format a net balance with a sign prefix (mirrors the web). Zero has no sign;
 * positive gets '+'; negative uses the unicode minus '−' (U+2212).
 * e.g. formatNet(1250, "PEN") → "+S/12.50", formatNet(-1250, "PEN") → "−S/12.50".
 */
export function formatNet(amount: number, currencyCode: string): string {
  if (amount === 0) return formatAmount(0, currencyCode);
  if (amount > 0) return `+${formatAmount(amount, currencyCode)}`;
  return `−${formatAmount(Math.abs(amount), currencyCode)}`;
}

/** Short date for expense rows, in es-PE (e.g. "abr 8"). */
export function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString("es-PE", { month: "short", day: "numeric" });
}
