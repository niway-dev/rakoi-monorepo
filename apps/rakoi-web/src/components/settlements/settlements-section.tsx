// apps/rakoi-web/src/components/settlements/settlements-section.tsx
import { useMemo, useRef, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import { getGroupBalances } from "@/server-functions/get-group-balances";
import { useBalancesDerived } from "./use-balances-derived";
import { useViewMode, type ViewMode } from "./use-view-mode";
import { ViewModeDropdown } from "./view-mode-dropdown";
import { PairDebtCard } from "./pair-debt-card";
import { SimplifiedDebtCard } from "./simplified-debt-card";
import { EmptyState } from "./empty-state";
import { PendingBanner } from "./pending-banner";
import { buildChain, simplifiedDebtId } from "@/lib/balances";
import type { PairDebt } from "@/lib/balances";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";
import { track } from "@/lib/analytics";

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
  const [viewMode, setViewMode] = useViewMode(groupId);

  const data = response?.data;
  const expenses = data?.expenses ?? [];
  const memberBreakdown = data?.memberBreakdown ?? [];
  const simplifiedDebts = data?.simplifiedDebts ?? [];
  const settlements = data?.settlements ?? [];

  const { pairDebts, consolidationMap } = useBalancesDerived({
    expenses,
    memberBreakdown,
    simplifiedDebts,
    currentMemberId,
  });

  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingScrollId) return;
    const el = cardRefs.current.get(pendingScrollId);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.setAttribute("data-highlight", "true");
    setTimeout(() => el.removeAttribute("data-highlight"), 1500);
    setPendingScrollId(null);
  }, [pendingScrollId, viewMode]);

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

  const handleComponentClick = (pairId: string) => {
    setViewMode("detailed");
    setPendingScrollId(pairId);
  };

  const handleViewChange = (next: ViewMode) => {
    setViewMode(next);
    track("settlements_view_mode_changed");
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display font-bold text-base text-fg">Who owes who?</h2>
        <ViewModeDropdown
          mode={viewMode}
          detailedCount={pairDebts.length}
          optimizedCount={simplifiedDebts.length}
          onChange={handleViewChange}
        />
      </div>
      <PendingBanner
        pending={pending}
        groupId={groupId}
        currencyCode={currencyCode}
        currentMemberId={currentMemberId}
      />
      <div className="space-y-2.5">
        {viewMode === "detailed"
          ? pairDebts.map((pair: PairDebt) => (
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
            ))
          : simplifiedDebts.map((debt) => {
              const id = simplifiedDebtId(debt.fromMemberId, debt.toMemberId);
              const entry = consolidationMap[id];
              if (!entry) return null;
              return (
                <SimplifiedDebtCard
                  key={id}
                  debt={debt}
                  entry={entry}
                  currencyCode={currencyCode}
                  groupId={groupId}
                  currentMemberId={currentMemberId}
                  onComponentClick={handleComponentClick}
                />
              );
            })}
      </div>
    </section>
  );
}
