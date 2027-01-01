import type { Locale } from "@/lib/locale-preference";

import { en } from "./en";
import { es } from "./es";
import type { Catalog } from "./es";

export type { Catalog };

export const CATALOGS: Record<Locale, Catalog> = { es, en };

/** The copy for a locale, for pure helpers that take the locale explicitly. */
export function catalogFor(locale: Locale): Catalog {
  return CATALOGS[locale];
}
