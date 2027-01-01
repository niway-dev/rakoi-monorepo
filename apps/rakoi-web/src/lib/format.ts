import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";

/** The locale dates are written in: Spanish is Peru's. */
export const dateLocale = (locale: string) => (locale === "es" ? "es-PE" : locale);

/**
 * Format centimos amount to display string with symbol and thousand separators.
 * e.g. formatAmount(1000025, "PEN") → "S/10,000.25"
 */
export function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 10 ** info.decimalPlaces).toFixed(info.decimalPlaces);
  const [intPart, decPart] = value.split(".");
  const formatted = intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${info.symbol}${formatted}${decPart !== undefined ? `.${decPart}` : ""}`;
}

/**
 * Format an ISO date string (the wire format from the API) in es-PE locale.
 * e.g. formatDate("2026-04-08T00:00:00Z") → "abr 8"
 */
export function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("es-PE", {
    month: "short",
    day: "numeric",
  });
}

/**
 * Format a net amount (difference) with a sign prefix and currency symbol.
 * - Zero returns just the formatted amount (no sign prefix)
 * - Positive amounts are prefixed with '+'
 * - Negative amounts are prefixed with unicode minus '−' (U+2212)
 * e.g. formatNet(1250, "PEN") → "+S/12.50", formatNet(-1250, "PEN") → "−S/12.50"
 */
export function formatNet(amount: number, currencyCode: string): string {
  if (amount === 0) return formatAmount(0, currencyCode);
  if (amount > 0) return `+${formatAmount(amount, currencyCode)}`;
  return `−${formatAmount(Math.abs(amount), currencyCode)}`;
}
