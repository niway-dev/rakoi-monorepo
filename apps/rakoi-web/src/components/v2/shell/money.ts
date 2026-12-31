import type { CurrencyCode } from "@rakoi/domain/money";
import { formatMoney } from "@rakoi/i18n/money";
import { CURRENCY_EXPONENT } from "@rakoi/domain/money";

/** The design writes soles as "S/ 1.00" in both languages. */
export function formatShellMoney(amountMinor: number, currency: string): string {
  return formatMoney(amountMinor, currency as CurrencyCode, "es-PE");
}

/** The same figure in two parts, for places that set the currency apart. */
export function splitShellMoney(amountMinor: number, currency: string) {
  const exponent = CURRENCY_EXPONENT[currency as CurrencyCode];
  const parts = new Intl.NumberFormat("es-PE", { style: "currency", currency }).formatToParts(
    amountMinor / 10 ** exponent,
  );
  return {
    currency: parts.find((part) => part.type === "currency")?.value ?? currency,
    amount: parts
      .filter((part) => part.type !== "currency")
      .map((part) => part.value)
      .join("")
      .trim(),
  };
}
