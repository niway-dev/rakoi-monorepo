export const LOCALES = ["es", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/**
 * The stored choice wins; otherwise the phone's language decides: English for
 * any `en*` locale, Spanish for everything else.
 */
export function resolveLocale(stored: string | null, device: string | undefined): Locale {
  const known = LOCALES.find((locale) => locale === stored);
  if (known) return known;
  return device?.toLowerCase().startsWith("en") ? "en" : "es";
}
