import type { CurrencyCode } from "../money/currency";

/** A USD→quote rate fetched from an external source. */
export interface RateQuote {
  quoteCurrency: CurrencyCode;
  /** Fixed decimal string at scale 8, e.g. "3.50000000". */
  rate: string;
  /** YYYY-MM-DD date of the quote (not the fetch date). */
  rateDate: string;
}

/** Port for loading daily USD→quote rates. */
export interface IRateSource {
  /** Identifier stored in exchange_rate.source, e.g. "frankfurter". */
  readonly source: string;
  fetchRates(): Promise<RateQuote[]>;
}
