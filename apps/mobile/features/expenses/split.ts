/**
 * Split a céntimos total evenly across `memberCount` members. Money is integer
 * minor units, so an even split rarely divides cleanly — the remainder is spread
 * one céntimo at a time across the first members, guaranteeing the parts always
 * sum back to the exact total (no lost/created céntimos). Pure so it can be
 * unit-tested without a device.
 *
 * splitEven(1000, 3) → [334, 333, 333]  (sums to 1000)
 */
export function splitEven(totalCents: number, memberCount: number): number[] {
  if (memberCount <= 0) return [];
  const base = Math.floor(totalCents / memberCount);
  let remainder = totalCents - base * memberCount;
  return Array.from({ length: memberCount }, () => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return base + extra;
  });
}

/**
 * Build the even-split `splits` payload the API expects: one entry per member
 * with their share. Keeps the wire shape in one place so the form and any future
 * caller agree.
 */
export function buildEvenSplits(
  totalCents: number,
  memberIds: string[],
): { memberId: string; amount: number }[] {
  const shares = splitEven(totalCents, memberIds.length);
  return memberIds.map((memberId, i) => ({ memberId, amount: shares[i]! }));
}
