import { CURRENCY_EXPONENT, isSupportedCurrency } from "@rakoi/domain/money";

export interface BillItem {
  name: string;
  amount: number;
  currency: string;
  dueDay: number;
}

export interface BillTotal {
  amount: number;
  currency: string;
}

export function fmt(amount: number, currency: string): string {
  const exponent = isSupportedCurrency(currency) ? CURRENCY_EXPONENT[currency] : 2;
  return (amount / 10 ** exponent).toFixed(exponent);
}

export function formatBillTotals(totals: BillTotal[]): string {
  return totals.map((total) => `${total.currency} ${fmt(total.amount, total.currency)}`).join(", ");
}
