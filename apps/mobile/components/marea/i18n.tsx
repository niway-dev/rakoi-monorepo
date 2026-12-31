import { createContext, use, useState } from "react";
import type { ReactNode } from "react";

import { CATALOGS } from "@/i18n";
import type { Catalog } from "@/i18n";
import { resolveLocale } from "@/lib/locale-preference";
import type { Locale } from "@/lib/locale-preference";
import { storage } from "@/lib/storage";

const STORAGE_KEY = "rakoi.locale";

interface MareaI18n {
  locale: Locale;
  /** Copy in the current language. */
  t: Catalog;
  setLocale: (locale: Locale) => void;
}

const MareaI18nContext = createContext<MareaI18n | null>(null);

export function MareaI18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() =>
    resolveLocale(storage.get(STORAGE_KEY), Intl.DateTimeFormat().resolvedOptions().locale),
  );

  return (
    <MareaI18nContext
      value={{
        locale,
        t: CATALOGS[locale],
        setLocale: (next) => {
          setLocaleState(next);
          storage.set(STORAGE_KEY, next);
        },
      }}
    >
      {children}
    </MareaI18nContext>
  );
}

export function useI18n(): MareaI18n {
  const i18n = use(MareaI18nContext);
  if (!i18n) throw new Error("useI18n needs a MareaI18nProvider above it");
  return i18n;
}
