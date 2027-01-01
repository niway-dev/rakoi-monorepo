import { Effect } from "effect";
import { isSupportedCurrency, parseRateToScaled } from "@rakoi/domain/money";
import type { ExchangeRate } from "@rakoi/domain/types";
import { ExchangeRateRepo, RateSource } from "../services";
import { InternalError } from "../errors";

export interface RejectedRate {
  quoteCurrency: string;
  rate: string;
  reason: string;
}

export interface RefreshExchangeRatesResult {
  saved: number;
  rejected: RejectedRate[];
}

const BASE_CURRENCY = "USD";
const MAX_MOVE_FACTOR = 10n;
// numeric(18,8) stores at most 18 total digits, i.e. 10 integer digits.
const MAX_STORED_RATE_SCALED = 10n ** 18n;

export const refreshExchangeRates = (
  now: Date = new Date(),
): Effect.Effect<RefreshExchangeRatesResult, InternalError, ExchangeRateRepo | RateSource> =>
  Effect.gen(function* () {
    const source = yield* RateSource;
    const repo = yield* ExchangeRateRepo;

    const quotes = yield* Effect.tryPromise({
      try: () => source.fetchRates(),
      catch: (cause) => new InternalError({ operation: "refreshExchangeRates:fetch", cause }),
    });

    const latest = yield* Effect.tryPromise({
      try: () => repo.getLatestAll(BASE_CURRENCY),
      catch: (cause) => new InternalError({ operation: "refreshExchangeRates:getLatest", cause }),
    });
    const latestByQuote = new Map(latest.map((rate) => [rate.quoteCurrency, rate]));

    const accepted: Omit<ExchangeRate, "id">[] = [];
    const rejected: RejectedRate[] = [];

    for (const quote of quotes) {
      const reject = (reason: string) => {
        rejected.push({ quoteCurrency: quote.quoteCurrency, rate: quote.rate, reason });
        console.warn(`[rates] rejected ${quote.quoteCurrency} ${quote.rate}: ${reason}`);
      };

      if (!isSupportedCurrency(quote.quoteCurrency) || quote.quoteCurrency === BASE_CURRENCY) {
        reject("unsupported currency");
        continue;
      }

      let scaled: bigint;
      try {
        scaled = parseRateToScaled(quote.rate);
      } catch (err) {
        reject(err instanceof Error ? err.message : "invalid rate");
        continue;
      }

      if (scaled >= MAX_STORED_RATE_SCALED) {
        reject(`rate ${quote.rate} does not fit numeric(18,8)`);
        continue;
      }

      const previous = latestByQuote.get(quote.quoteCurrency);
      if (previous) {
        let previousScaled: bigint | null = null;
        try {
          previousScaled = parseRateToScaled(previous.rate);
        } catch {
          previousScaled = null;
        }
        if (
          previousScaled !== null &&
          (scaled > previousScaled * MAX_MOVE_FACTOR || scaled * MAX_MOVE_FACTOR < previousScaled)
        ) {
          reject(`moved more than 10x from ${previous.rate}`);
          continue;
        }
      }

      accepted.push({
        baseCurrency: BASE_CURRENCY,
        quoteCurrency: quote.quoteCurrency,
        rate: quote.rate,
        rateDate: quote.rateDate,
        fetchedAt: now,
        source: source.source,
      });
    }

    if (accepted.length > 0) {
      yield* Effect.tryPromise({
        try: () => repo.upsertMany(accepted),
        catch: (cause) => new InternalError({ operation: "refreshExchangeRates:upsert", cause }),
      });
    }

    return { saved: accepted.length, rejected };
  });
