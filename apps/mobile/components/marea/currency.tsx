import { createContext, use, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import {
  CURRENCY_PREFERENCES,
  DEFAULT_CURRENCY,
  parseCurrencyPreference,
} from "@/lib/currency-preference";
import type { CurrencyPreference } from "@/lib/currency-preference";
import { storage } from "@/lib/storage";

const STORAGE_KEY = "rakoi.currency";

// The stored preference lives outside React so the web export can prerender in
// soles (its server snapshot) and switch to the device's currency right after
// hydration without a mismatch.
let currentCurrency: CurrencyPreference | null = null;
const listeners = new Set<() => void>();

function snapshotCurrency(): CurrencyPreference | null {
  currentCurrency ??= parseCurrencyPreference(storage.get(STORAGE_KEY));
  return currentCurrency;
}

function subscribeCurrency(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function saveCurrency(currency: CurrencyPreference) {
  currentCurrency = currency;
  storage.set(STORAGE_KEY, currency);
  for (const listener of listeners) listener();
}

interface MareaCurrency {
  currency: CurrencyPreference;
  /** False while the web export hydrates before reading the device; native is ready at once. */
  ready: boolean;
  setCurrency: (currency: CurrencyPreference) => void;
}

const READY_VALUES = Object.fromEntries(
  CURRENCY_PREFERENCES.map((currency) => [
    currency,
    { currency, ready: true, setCurrency: saveCurrency },
  ]),
) as Record<CurrencyPreference, MareaCurrency>;

const LOADING_VALUE: MareaCurrency = {
  currency: DEFAULT_CURRENCY,
  ready: false,
  setCurrency: saveCurrency,
};

const MareaCurrencyContext = createContext<MareaCurrency | null>(null);

export function MareaCurrencyProvider({ children }: { children: ReactNode }) {
  const stored = useSyncExternalStore(subscribeCurrency, snapshotCurrency, () => null);
  return (
    <MareaCurrencyContext value={stored === null ? LOADING_VALUE : READY_VALUES[stored]}>
      {children}
    </MareaCurrencyContext>
  );
}

export function useCurrencyPreference(): MareaCurrency {
  const currency = use(MareaCurrencyContext);
  if (!currency) throw new Error("useCurrencyPreference needs a MareaCurrencyProvider above it");
  return currency;
}
