import { z } from "zod";
import { divideRoundHalfEven, SUPPORTED_CURRENCIES } from "@rakoi/domain/money";
import type { IRateSource, RateQuote } from "@rakoi/domain/rates";

export const FRANKFURTER_URL =
  "https://api.frankfurter.dev/v2/rates?base=USD&quotes=PEN,COP,CLP,ARS,EUR,JPY,MXN,BRL,GBP";

export const FRANKFURTER_TIMEOUT_MS = 10_000;

const RATE_SCALE = 8;

const frankfurterRowSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  base: z.literal("USD"),
  quote: z.enum(SUPPORTED_CURRENCIES),
  rate: z.number().finite(),
});

const frankfurterResponseSchema = z.array(frankfurterRowSchema);

/**
 * Convert a JSON rate number to a fixed scale-8 decimal string. String(number)
 * gives the shortest decimal representation (e.g. "1e-7", "1628.48"), which we
 * expand with BigInt arithmetic instead of toFixed so no float arithmetic
 * touches the stored rate.
 */
export function formatRateFixed8(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Invalid rate ${value}`);
  }
  const text = String(value);
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(text);
  if (!match) {
    throw new RangeError(`Invalid rate ${text}`);
  }
  const sign = match[1] ?? "";
  const intPart = match[2] ?? "0";
  const fracPart = match[3] ?? "";
  const exponent = Number(match[4] ?? 0) - fracPart.length + RATE_SCALE;
  const digits = BigInt(intPart + fracPart);

  let scaled: bigint;
  if (exponent >= 0) {
    scaled = digits * 10n ** BigInt(exponent);
  } else {
    scaled = divideRoundHalfEven(digits, 10n ** BigInt(-exponent));
  }

  if (scaled === 0n) return "0.00000000";
  const padded = scaled.toString().padStart(RATE_SCALE + 1, "0");
  const integer = padded.slice(0, padded.length - RATE_SCALE);
  const fraction = padded.slice(padded.length - RATE_SCALE);
  return `${sign}${integer}.${fraction}`;
}

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export interface FrankfurterRateSourceOptions {
  fetch?: FetchFn;
  timeoutMs?: number;
}

export class FrankfurterRateSource implements IRateSource {
  readonly source = "frankfurter";
  private readonly fetchFn: FetchFn;
  private readonly timeoutMs: number;

  constructor(options: FrankfurterRateSourceOptions = {}) {
    this.fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
    this.timeoutMs = options.timeoutMs ?? FRANKFURTER_TIMEOUT_MS;
  }

  async fetchRates(): Promise<RateQuote[]> {
    const response = await this.fetchFn(FRANKFURTER_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Frankfurter responded ${response.status}`);
    }
    const rows = frankfurterResponseSchema.parse(await response.json());
    return rows.map((row) => ({
      quoteCurrency: row.quote,
      rate: formatRateFixed8(row.rate),
      rateDate: row.date,
    }));
  }
}
