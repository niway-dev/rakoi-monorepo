import type { ObjectProperties } from "../types";

export const SPLIT_TYPES = {
  EVEN: "even",
  AMOUNTS: "amounts",
  EXTRAS: "extras",
} as const;

export type SplitType = ObjectProperties<typeof SPLIT_TYPES>;

export const SPLIT_TYPE_VALUES = [
  SPLIT_TYPES.EVEN,
  SPLIT_TYPES.AMOUNTS,
  SPLIT_TYPES.EXTRAS,
] as const;

export function isValidSplitType(value: string): value is SplitType {
  return Object.values(SPLIT_TYPES).includes(value as SplitType);
}

/** Distribute totalCents equally among memberIds, with remainder cents to first N members */
export function splitEvenly(
  totalCents: number,
  memberIds: string[],
): { memberId: string; amount: number }[] {
  const count = memberIds.length;
  if (count === 0) return [];
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return memberIds.map((id, i) => ({
    memberId: id,
    amount: base + (i < remainder ? 1 : 0),
  }));
}

/**
 * Model B: extras come out of the shared pool.
 * shared_pool = total - sum(extras)
 * each person pays: (shared_pool / N) + their_extra
 */
export function splitWithExtras(
  totalCents: number,
  memberIds: string[],
  extras: Map<string, number>,
): { memberId: string; amount: number; extraAmount: number }[] {
  const count = memberIds.length;
  if (count === 0) return [];
  const totalExtras = Array.from(extras.values()).reduce((s, v) => s + v, 0);
  const sharedPool = totalCents - totalExtras;
  const base = Math.floor(sharedPool / count);
  const remainder = sharedPool - base * count;

  return memberIds.map((id, i) => {
    const baseAmount = base + (i < remainder ? 1 : 0);
    const extra = extras.get(id) ?? 0;
    return {
      memberId: id,
      amount: baseAmount + extra,
      extraAmount: extra,
    };
  });
}

/** Validate that split amounts sum to the expense total (+-1 centavo tolerance) */
export function validateSplitAmounts(
  totalCents: number,
  amounts: number[],
): { valid: boolean; difference: number } {
  const sum = amounts.reduce((s, a) => s + a, 0);
  const diff = sum - totalCents;
  return { valid: Math.abs(diff) <= 1, difference: diff };
}

/** Validate extras don't exceed the total */
export function validateExtras(
  totalCents: number,
  totalExtras: number,
): { valid: boolean; sharedPool: number } {
  const sharedPool = totalCents - totalExtras;
  return { valid: sharedPool > 0, sharedPool };
}
