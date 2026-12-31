import type { CurrencyCode } from "@rakoi/domain/money";
import { formatMoney } from "@rakoi/i18n/money";

/** The design writes soles as "S/ 1.00" in both languages. */
export function formatShellMoney(amountMinor: number, currency: string): string {
  return formatMoney(amountMinor, currency as CurrencyCode, "es-PE");
}
