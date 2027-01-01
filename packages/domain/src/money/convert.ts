import { CURRENCY_EXPONENT, type CurrencyCode } from "./currency";

/** Rate decimals stored/used at scale 8 (matches numeric(18,8), doc 03). */
const RATE_SCALE = 8;

/**
 * Parse a positive decimal rate string ("0.02465000") into a scaled BigInt at
 * scale 8 (→ 2465000n). Never uses parseFloat — no float ever touches the money
 * path (doc 02/05).
 */
export function parseRateToScaled(rate: string): bigint {
  if (!/^\d+(\.\d{1,8})?$/.test(rate)) {
    throw new RangeError(`Invalid rate "${rate}" (max ${RATE_SCALE} decimals)`);
  }
  const [intPart, fracPart = ""] = rate.split(".");
  const scaled = BigInt(intPart + fracPart.padEnd(RATE_SCALE, "0"));
  if (scaled <= 0n) throw new RangeError(`rate must be positive, got "${rate}"`);
  return scaled;
}

/** Integer division with banker's rounding (half to even). `den` must be > 0. */
export function divideRoundHalfEven(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new RangeError("denominator must be positive");
  const q = numerator / denominator;
  const r = numerator % denominator;
  if (r === 0n) return q;
  const twice = r * 2n;
  if (twice < denominator) return q;
  if (twice > denominator) return q + 1n;
  return q % 2n === 0n ? q : q + 1n; // exactly half → round to even
}

/**
 * Convert an integer minor amount from one currency to another at a given rate
 * (doc 05 §aritmética). All-integer BigInt math + banker's rounding → zero float,
 * zero precision loss. The result is a SUGGESTION; the user confirms the final
 * amount (D9). Negative amounts (ledger/consolidated) are supported.
 *
 *   convertMinor(10000, "JPY", "PEN", "0.02465") === 24650
 *   convertMinor(150,   "PEN", "JPY", "40.5680") === 61
 */
export function convertMinor(
  amountMinorFrom: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rate: string,
): number {
  if (!Number.isInteger(amountMinorFrom)) {
    throw new RangeError(`amountMinorFrom must be an integer, got ${amountMinorFrom}`);
  }
  const rateScaled = parseRateToScaled(rate);
  const expFrom = CURRENCY_EXPONENT[from];
  const expTo = CURRENCY_EXPONENT[to];

  const sign = amountMinorFrom < 0 ? -1n : 1n;
  const absAmount = BigInt(Math.abs(amountMinorFrom));

  const numerator = absAmount * rateScaled * 10n ** BigInt(expTo);
  const denominator = 10n ** BigInt(RATE_SCALE + expFrom);
  const resultAbs = divideRoundHalfEven(numerator, denominator);

  const result = Number(sign * resultAbs);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError(`Converted amount out of safe integer range: ${result}`);
  }
  return result;
}

/**
 * Derive a direct pair rate from the USD pivot (doc 05): rate(from→to) =
 * rate(USD→to) / rate(USD→from). Returned as a scale-8 decimal string, which is
 * what gets frozen in the settlement (the user signs the direct pair, not the
 * two USD legs).
 */
export function deriveCrossRate(usdToFrom: string, usdToTo: string): string {
  const from = parseRateToScaled(usdToFrom); // scale 8
  const to = parseRateToScaled(usdToTo); // scale 8
  // (to / from) at scale 8 → multiply numerator by 10^8 before dividing.
  const scaled = divideRoundHalfEven(to * 10n ** BigInt(RATE_SCALE), from);
  const s = scaled.toString().padStart(RATE_SCALE + 1, "0");
  const intPart = s.slice(0, s.length - RATE_SCALE);
  const fracPart = s.slice(s.length - RATE_SCALE);
  return `${intPart}.${fracPart}`;
}
