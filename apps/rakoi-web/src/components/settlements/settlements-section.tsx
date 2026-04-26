// apps/rakoi-web/src/components/settlements/settlements-section.tsx
import { useMemo, useRef } from "react";
import { useQuery, queryOptions } from "@tanstack/react-query";
import { getGroupBalances } from "@/server-functions/get-group-balances";
import { useBalancesDerived } from "./use-balances-derived";
import { useViewMode } from "./use-view-mode";
import { PairDebtCard } from "./pair-debt-card";
import { EmptyState } from "./empty-state";
import { PendingBanner } from "./pending-banner";
import { buildChain } from "@/lib/balances";
import type { PairDebt } from "@/lib/balances";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";

export const settlementsBalancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["group-balances", groupId],
    queryFn: () => getGroupBalances({ data: { groupId } }),
  });

export type SettlementsSectionProps = {
  groupId: string;
  currentMemberId: string | undefined;
  currencyCode: string;
};

export function SettlementsSection({
  groupId,
  currentMemberId,
  currencyCode,
}: SettlementsSectionProps) {
  const { data: response } = useQuery(settlementsBalancesQueryOptions(groupId));
  const [viewMode] = useViewMode(groupId);

  const data = response?.data;
  const expenses = data?.expenses ?? [];
  const memberBreakdown = data?.memberBreakdown ?? [];
  const simplifiedDebts = data?.simplifiedDebts ?? [];
  const settlements = data?.settlements ?? [];

  const { pairDebts } = useBalancesDerived({
    expenses,
    memberBreakdown,
    simplifiedDebts,
    currentMemberId,
  });

  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const paymentsByPair = useMemo(() => {
    const map = new Map<string, (typeof settlements)[number]["payments"]>();
    for (const s of settlements) {
      const key = `pair-${s.debtorId}-${s.creditorId}`;
      const list = map.get(key) ?? [];
      list.push(...s.payments);
      map.set(key, list);
    }
    return map;
  }, [settlements]);

  const paidByPair = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of settlements) {
      const key = `pair-${s.debtorId}-${s.creditorId}`;
      const paid = s.originalAmount - s.remainingAmount;
      map.set(key, (map.get(key) ?? 0) + paid);
    }
    return map;
  }, [settlements]);

  const pending = useMemo(
    () =>
      settlements.flatMap((s) =>
        s.creditorId === currentMemberId
          ? s.payments
              .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
              .map((p) => ({ ...p, settlement: s }))
          : [],
      ),
    [settlements, currentMemberId],
  );

  if (pairDebts.length === 0) {
    return (
      <section>
        <h2 className="font-display font-bold text-base text-fg mb-3">Who owes who?</h2>
        <EmptyState />
      </section>
    );
  }

  // viewMode === "optimized" branch is wired in Task 18.
  return (
    <section>
      <h2 className="font-display font-bold text-base text-fg mb-3">Who owes who?</h2>
      <PendingBanner
        pending={pending}
        groupId={groupId}
        currencyCode={currencyCode}
        currentMemberId={currentMemberId}
      />
      <div className="space-y-2.5">
        {pairDebts.map((pair: PairDebt) => (
          <PairDebtCard
            key={pair.id}
            ref={(el) => {
              if (el) cardRefs.current.set(pair.id, el);
              else cardRefs.current.delete(pair.id);
            }}
            pair={pair}
            rows={buildChain(pair, expenses)}
            payments={paymentsByPair.get(pair.id) ?? []}
            paidAmount={paidByPair.get(pair.id) ?? 0}
            currencyCode={currencyCode}
            groupId={groupId}
            currentMemberId={currentMemberId}
          />
        ))}
      </div>
      {viewMode === "optimized" && null /* filled in Task 18 */}
    </section>
  );
}
