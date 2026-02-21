import type { ObjectProperties } from "../types";

export const CURRENCIES = {
  PEN: "PEN",
  USD: "USD",
} as const;

export type Currency = ObjectProperties<typeof CURRENCIES>;

export const CURRENCY_VALUES = [CURRENCIES.PEN, CURRENCIES.USD] as const;

export function isValidCurrency(value: string): value is Currency {
  return Object.values(CURRENCIES).includes(value as Currency);
}

export const CURRENCY_INFO: Record<
  Currency,
  { name: string; symbol: string; decimalPlaces: number }
> = {
  PEN: { name: "Sol peruano", symbol: "S/", decimalPlaces: 2 },
  USD: { name: "US Dollar", symbol: "$", decimalPlaces: 2 },
};
