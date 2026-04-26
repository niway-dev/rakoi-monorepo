// apps/rakoi-web/src/lib/balances/consolidation-map.ts
import type { PairDebt, SimplifiedDebt, ConsolidationEntry } from "./types";
import { simplifiedDebtId } from "./types";

export function buildConsolidationMap(
  pairs: PairDebt[],
  simplifiedDebts: SimplifiedDebt[],
): Record<string, ConsolidationEntry> {
  const remaining: Record<string, number> = {};
  for (const p of pairs) remaining[p.id] = p.netAmount;

  const pairsByDebtor: Record<string, PairDebt[]> = {};
  for (const p of pairs) {
    (pairsByDebtor[p.debtorId] ??= []).push(p);
  }

  const result: Record<string, ConsolidationEntry> = {};

  for (const sd of simplifiedDebts) {
    const entryId = simplifiedDebtId(sd.fromMemberId, sd.toMemberId);
    const components: ConsolidationEntry["components"] = [];
    let needed = sd.amount;

    const debtorPairs = pairsByDebtor[sd.fromMemberId] ?? [];

    // 1. Direct: same (debtor, creditor)
    const direct = debtorPairs.find((p) => p.creditorId === sd.toMemberId);
    if (direct && remaining[direct.id]! > 0) {
      const take = Math.min(remaining[direct.id]!, needed);
      remaining[direct.id]! -= take;
      needed -= take;
      components.push({ pairDebt: direct, amountAbsorbed: take, isDirect: true });
    }

    // 2. Redirected: any other pair with same debtor, sorted by remaining desc
    while (needed > 0) {
      const candidates = debtorPairs
        .filter((p) => p.creditorId !== sd.toMemberId && remaining[p.id]! > 0)
        .sort((a, b) => remaining[b.id]! - remaining[a.id]!);
      const next = candidates[0];
      if (!next) break;
      const take = Math.min(remaining[next.id]!, needed);
      remaining[next.id]! -= take;
      needed -= take;
      components.push({ pairDebt: next, amountAbsorbed: take, isDirect: false });
    }

    result[entryId] = { simplifiedDebtId: entryId, components };
  }

  return result;
}
