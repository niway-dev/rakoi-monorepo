import {
  CURRENCY_EXPONENT,
  SUPPORTED_CURRENCIES,
  isSupportedCurrency,
  type CurrencyCode,
} from "../money/currency";

export type Currency = CurrencyCode;

export const CURRENCIES = Object.fromEntries(SUPPORTED_CURRENCIES.map((code) => [code, code])) as {
  readonly [K in CurrencyCode]: K;
};

export const CURRENCY_VALUES = SUPPORTED_CURRENCIES;

export function isValidCurrency(value: string): value is Currency {
  return isSupportedCurrency(value);
}

const CURRENCY_NAMES: Record<CurrencyCode, string> = {
  PEN: "Sol peruano",
  USD: "US Dollar",
  EUR: "Euro",
  JPY: "Japanese yen",
  MXN: "Mexican peso",
  COP: "Colombian peso",
  CLP: "Chilean peso",
  BRL: "Brazilian real",
  ARS: "Argentine peso",
  GBP: "British pound",
};

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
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

export const CURRENCY_INFO = Object.fromEntries(
  SUPPORTED_CURRENCIES.map((code) => [
    code,
    {
      name: CURRENCY_NAMES[code],
      symbol: CURRENCY_SYMBOLS[code],
      decimalPlaces: CURRENCY_EXPONENT[code],
    },
  ]),
) as Record<Currency, { name: string; symbol: string; decimalPlaces: number }>;
