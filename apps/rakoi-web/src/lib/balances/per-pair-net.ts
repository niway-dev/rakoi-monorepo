// apps/rakoi-web/src/lib/balances/per-pair-net.ts
import type { MemberBreakdown, PairDebt } from "./types";
import { pairDebtId } from "./types";
import type { PerPairMatrix } from "./per-pair-matrix";

export function computePairDebts(
  matrix: PerPairMatrix,
  members: MemberBreakdown[],
  currentMemberId: string | undefined,
): PairDebt[] {
  const nameMap: Record<string, string> = {};
  for (const m of members) nameMap[m.memberId] = m.displayName;

  const memberIds = members.map((m) => m.memberId);
  const seen = new Set<string>();
  const debts: PairDebt[] = [];

  for (const a of memberIds) {
    for (const b of memberIds) {
      if (a === b) continue;
      const orderedKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seen.has(orderedKey)) continue;
      seen.add(orderedKey);

      const aOwesB = matrix[a]?.[b] ?? 0;
      const bOwesA = matrix[b]?.[a] ?? 0;
      const net = aOwesB - bOwesA;

      if (net === 0) continue;

      const debtorId = net > 0 ? a : b;
      const creditorId = net > 0 ? b : a;
      const netAmount = Math.abs(net);

      debts.push({
        id: pairDebtId(debtorId, creditorId),
        debtorId,
        debtorName: nameMap[debtorId] ?? "Unknown",
        creditorId,
        creditorName: nameMap[creditorId] ?? "Unknown",
        netAmount,
        rawForward: matrix[debtorId]?.[creditorId] ?? 0,
        rawReverse: matrix[creditorId]?.[debtorId] ?? 0,
      });
    }
  }

  return debts.sort((x, y) => {
    const xMine = x.debtorId === currentMemberId || x.creditorId === currentMemberId ? 0 : 1;
    const yMine = y.debtorId === currentMemberId || y.creditorId === currentMemberId ? 0 : 1;
    if (xMine !== yMine) return xMine - yMine;
    return y.netAmount - x.netAmount;
  });
}
