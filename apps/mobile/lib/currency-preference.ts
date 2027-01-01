/** Currencies of Ajustes, also offered by Agregar. */
export const MAIN_CURRENCIES = ["PEN", "USD", "EUR"] as const;
/** Two-decimal currencies under "Otra moneda"; JPY and CLP stay out because the web divides by 100. */
export const OTHER_CURRENCIES = ["MXN", "COP", "BRL", "ARS", "GBP"] as const;
export const CURRENCY_PREFERENCES = [...MAIN_CURRENCIES, ...OTHER_CURRENCIES] as const;
export type CurrencyPreference = (typeof CURRENCY_PREFERENCES)[number];
export const DEFAULT_CURRENCY: CurrencyPreference = "PEN";

/** Read a stored preference; anything missing or no longer offered means soles. */
export function parseCurrencyPreference(stored: string | null): CurrencyPreference {
  return CURRENCY_PREFERENCES.find((currency) => currency === stored) ?? DEFAULT_CURRENCY;
}
