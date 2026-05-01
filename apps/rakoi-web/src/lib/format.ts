import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";

/**
 * Format centimos amount to display string with symbol and thousand separators.
 * e.g. formatAmount(1000025, "PEN") → "S/10,000.25"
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
 * Format a date in es-PE locale with short month and numeric day.
 * e.g. formatDate(new Date("2026-04-08")) → "abr 8"
 */
export function formatDate(date: Date): string {
  return date.toLocaleDateString("es-PE", {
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

export function formatTimeAgo(dateInput: Date | string): string {
  const now = Date.now();
  const date = new Date(dateInput).getTime();
  const diffMs = now - date;
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) return "just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(dateInput).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
