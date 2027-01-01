/**
 * Even split by the largest-remainder method (D3, doc 04). The caller passes
 * participants in the canonical order (payer first, then `joined_at` asc); the
 * first `rem` participants receive one extra minor unit. Deterministic and
 * lossless: the parts always sum back to the total (critical for offline/sync
 * where two clients must compute byte-identical splits).
 *
 *   splitEven(1000, 3) → [334, 333, 333]
 *   splitEven(100, 7)  → [15, 15, 14, 14, 14, 14, 14]
 */
export function splitEven(totalMinor: number, participantCount: number): number[] {
  if (!Number.isInteger(totalMinor)) {
    throw new RangeError(`totalMinor must be an integer, got ${totalMinor}`);
  }
  if (participantCount <= 0) return [];
  const base = Math.floor(totalMinor / participantCount);
  const rem = totalMinor - base * participantCount; // 0 <= rem < participantCount
  return Array.from({ length: participantCount }, (_, i) => base + (i < rem ? 1 : 0));
}

/**
 * Validate an explicit "by amounts" split (doc 04): the parts must sum to the
 * total exactly, in minor units. No silent auto-adjust.
 */
export function isExactSplit(totalMinor: number, parts: readonly number[]): boolean {
  return parts.reduce((sum, p) => sum + p, 0) === totalMinor;
}
