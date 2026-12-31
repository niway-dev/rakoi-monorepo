import { createContext, use, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import { CATALOGS } from "@/i18n";
import type { Catalog } from "@/i18n";
import { resolveLocale } from "@/lib/locale-preference";
import type { Locale } from "@/lib/locale-preference";
import { storage } from "@/lib/storage";

const STORAGE_KEY = "rakoi.locale";

// The stored language and the device language live outside React so the web
// export can prerender in Spanish (its server snapshot) and switch to the
// person's language right after hydration without a mismatch.
let currentLocale: Locale | null = null;
const listeners = new Set<() => void>();

function snapshotLocale(): Locale {
  currentLocale ??= resolveLocale(
    storage.get(STORAGE_KEY),
    Intl.DateTimeFormat().resolvedOptions().locale,
  );
  return currentLocale;
}

function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function saveLocale(locale: Locale) {
  currentLocale = locale;
  storage.set(STORAGE_KEY, locale);
  for (const listener of listeners) listener();
}

const SERVER_LOCALE: Locale = "es";

interface MareaI18n {
  locale: Locale;
  /** Copy in the current language. */
  t: Catalog;
  setLocale: (locale: Locale) => void;
}

const MareaI18nContext = createContext<MareaI18n | null>(null);

// One stable value per locale, so consumers do not re-render or invalidate
// memoized work on every render of the provider.
const I18N_VALUES: Record<Locale, MareaI18n> = {
  es: { locale: "es", t: CATALOGS.es, setLocale: saveLocale },
  en: { locale: "en", t: CATALOGS.en, setLocale: saveLocale },
};

export function MareaI18nProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribeLocale, snapshotLocale, () => SERVER_LOCALE);

  return <MareaI18nContext value={I18N_VALUES[locale]}>{children}</MareaI18nContext>;
}

export function useI18n(): MareaI18n {
  const i18n = use(MareaI18nContext);
  if (!i18n) throw new Error("useI18n needs a MareaI18nProvider above it");
  return i18n;
}
