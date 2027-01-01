import { CURRENCY_INFO, type Currency } from "../constants";
import { CURRENCY_EXPONENT, isSupportedCurrency } from "./currency";

/**
 * Formats integer minor units for notification copy using the currency symbol
 * and its ISO exponent. Symbols never contain spaces: the mobile parser reads
 * the amount with `(\S+)`.
 */
export function formatMoneyForNotification(amountMinor: number, currencyCode: string): string {
  const exponent = isSupportedCurrency(currencyCode) ? CURRENCY_EXPONENT[currencyCode] : 2;
  const symbol = CURRENCY_INFO[currencyCode as Currency]?.symbol ?? currencyCode;
  const sign = amountMinor < 0 ? "-" : "";
  const abs = Math.abs(amountMinor);
  const divisor = 10 ** exponent;
  const whole = Math.floor(abs / divisor);
  const fraction = exponent > 0 ? `.${String(abs % divisor).padStart(exponent, "0")}` : "";
  return `${sign}${symbol}${whole}${fraction}`;
}
