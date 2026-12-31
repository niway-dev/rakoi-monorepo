import {
  convertMinor,
  deriveCrossRate,
  isSupportedCurrency,
  parseRateToScaled,
} from "@rakoi/domain/money";
import type { CurrencyCode } from "@rakoi/domain/money";

/** `/rates/latest` row as the app reads it. */
export interface RateRow {
  quote: string;
  rate: string;
  rateDate: string;
  source?: string;
}

export interface RatesSnapshot {
  base: string;
  rates: RateRow[];
  fetchedAt: string | null;
}

/** Integer minor-unit figures of one currency, e.g. `{ owed, owes }`. */
export interface CurrencyValues {
  currency: string;
  values: Record<string, number>;
}

export interface ConvertedTotals {
  /** True only when at least one amount of another currency was converted. */
  converted: boolean;
  /** Currency shown on the card. */
  currency: string;
  /** Card figures, all in `currency`. */
  values: Record<string, number>;
  /** Currencies that keep a line of their own, in the caller's order. */
  others: CurrencyValues[];
  /** Date of the newest rate used; null unless converted. */
  rateDate: string | null;
}

const USD_RATE = "1.00000000";

function hasAmount(values: Record<string, number>): boolean {
  return Object.values(values).some((amount) => amount !== 0);
}

function usableUsdRates(rates: RatesSnapshot | null | undefined): Map<string, RateRow> {
  const rows = new Map<string, RateRow>();
  for (const row of rates?.rates ?? []) {
    if (row.quote === "USD") continue;
    try {
      parseRateToScaled(row.rate);
    } catch {
      continue;
    }
    rows.set(row.quote, row);
  }
  return rows;
}

/**
 * Convert per-currency integer totals into one currency when every needed rate
 * exists. Amounts of different currencies are never added as they are: if any
 * needed rate is missing (or malformed), nothing is converted and the totals
 * stay one line per currency. Each field is converted once and summed, never
 * rounded and then multiplied.
 *
 * `/rates/latest` gives USD→X rows and no USD→USD row, so every pair goes
 * through the USD pivot with `deriveCrossRate`. When nothing converts, the
 * card shows the target if it has an amount; otherwise the first entry with an
 * amount in the caller's order (each screen ranks currencies its own way,
 * which is not comparable across currencies without rates). With no amount
 * anywhere, the card shows zero in the target currency.
 */
export function convertTotals(
  totals: CurrencyValues[],
  target: string,
  rates: RatesSnapshot | null | undefined,
): ConvertedTotals {
  if (totals.length === 0) {
    return { converted: false, currency: target, values: {}, others: [], rateDate: null };
  }

  const targetCode = isSupportedCurrency(target) ? target : null;
  const usdRows = usableUsdRates(rates);
  const targetUsd =
    targetCode === null
      ? null
      : targetCode === "USD"
        ? { rate: USD_RATE, rateDate: null }
        : (usdRows.get(targetCode) ?? null);

  const plans: { entry: CurrencyValues; rate: string | null }[] = [];
  let needsConversion = false;
  let canConvert = targetCode !== null && targetUsd !== null;
  let newestDate: string | null = null;

  for (const entry of totals) {
    if (entry.currency === target) {
      plans.push({ entry, rate: null });
      continue;
    }
    if (!hasAmount(entry.values)) {
      // A zero amount of another currency needs no rate and adds nothing.
      plans.push({ entry, rate: null });
      continue;
    }
    needsConversion = true;
    if (!canConvert || !isSupportedCurrency(entry.currency) || !targetUsd) {
      canConvert = false;
      plans.push({ entry, rate: null });
      continue;
    }
    const fromUsd =
      entry.currency === "USD" ? { rate: USD_RATE, rateDate: null } : usdRows.get(entry.currency);
    if (!fromUsd) {
      canConvert = false;
      plans.push({ entry, rate: null });
      continue;
    }
    let rate: string;
    try {
      rate = deriveCrossRate(fromUsd.rate, targetUsd.rate);
      parseRateToScaled(rate);
    } catch {
      canConvert = false;
      plans.push({ entry, rate: null });
      continue;
    }
    plans.push({ entry, rate });
    for (const date of [fromUsd.rateDate, targetUsd.rateDate]) {
      if (date && (newestDate === null || date > newestDate)) newestDate = date;
    }
  }

  if (canConvert && needsConversion && newestDate !== null && targetCode !== null) {
    const sums: Record<string, number> = {};
    let ok = true;
    try {
      for (const { entry, rate } of plans) {
        if (entry.currency === target) {
          for (const [field, amount] of Object.entries(entry.values)) {
            sums[field] = (sums[field] ?? 0) + amount;
          }
        } else if (rate !== null) {
          const from = entry.currency as CurrencyCode;
          for (const [field, amount] of Object.entries(entry.values)) {
            if (amount === 0) continue;
            sums[field] = (sums[field] ?? 0) + convertMinor(amount, from, targetCode, rate);
          }
        }
      }
    } catch {
      // A rate or amount outside the supported range falls back to no conversion.
      ok = false;
    }
    if (ok) {
      return {
        converted: true,
        currency: target,
        values: sums,
        others: [],
        rateDate: newestDate,
      };
    }
  }

  const preferred = totals.find((entry) => entry.currency === target);
  const card =
    preferred && hasAmount(preferred.values)
      ? preferred
      : totals.find((entry) => hasAmount(entry.values));
  if (!card) {
    return { converted: false, currency: target, values: {}, others: [], rateDate: null };
  }
  return {
    converted: false,
    currency: card.currency,
    values: { ...card.values },
    others: totals
      .filter((entry) => entry !== card && hasAmount(entry.values))
      .map((entry) => ({ currency: entry.currency, values: { ...entry.values } })),
    rateDate: null,
  };
}
