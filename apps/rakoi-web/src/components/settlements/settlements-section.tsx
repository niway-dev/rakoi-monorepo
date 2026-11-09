// apps/rakoi-web/src/components/settlements/settlements-section.tsx
import { useMemo, useRef, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import { api } from "@/lib/api-client";
import { useBalancesDerived } from "./use-balances-derived";
import { PairDebtCard } from "./pair-debt-card";
import { SimplifiedDebtCard } from "./simplified-debt-card";
import { CurrencyBalancesPanel } from "./currency-balances-panel";
import { EmptyState } from "./empty-state";
import { PendingBanner } from "./pending-banner";
import { buildChain, simplifiedDebtId } from "@/lib/balances";
import type { PairDebt } from "@/lib/balances";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";
import { track } from "@/lib/analytics";
import { Drawer, DrawerContent, Button } from "@rakoi/web-ui";

export const settlementsBalancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["group-balances", groupId],
    queryFn: () => api.groups.getBalances({ groupId }),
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
  const t = useTranslations("settlements");
  const { data: response } = useQuery(settlementsBalancesQueryOptions(groupId));
  const [detailedOpen, setDetailedOpen] = useState(false);

  const data = response?.data;
  const expenses = data?.expenses ?? [];
  const memberBreakdown = data?.memberBreakdown ?? [];
  const simplifiedDebts = data?.simplifiedDebts ?? [];
  const simplifiedDebtsByCurrency = data?.simplifiedDebtsByCurrency;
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
  }, [pendingScrollId, detailedOpen]);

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
        <h2 className="font-display font-bold text-base text-fg mb-3">{t("whoOwesWho")}</h2>
        <EmptyState />
        <CurrencyBalancesPanel simplifiedDebtsByCurrency={simplifiedDebtsByCurrency} />
      </section>
    );
  }

  const handleComponentClick = (pairId: string) => {
    setDetailedOpen(true);
    setPendingScrollId(pairId);
    track("settlements_view_mode_changed");
  };

  const detailedList = (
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
  );

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display font-bold text-base text-fg">{t("whoOwesWho")}</h2>
        {simplifiedDebts.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="text-xs h-7"
            onClick={() => setDetailedOpen(true)}
          >
            {t("detailedButton", { count: String(pairDebts.length) })}
          </Button>
        )}
      </div>
      <PendingBanner
        pending={pending}
        groupId={groupId}
        currencyCode={currencyCode}
        currentMemberId={currentMemberId}
      />

      {simplifiedDebts.length > 0 ? (
        <div className="space-y-2.5">
          {simplifiedDebts.map((debt) => {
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
                paymentsByPair={paymentsByPair}
                onComponentClick={handleComponentClick}
              />
            );
          })}
        </div>
      ) : (
        detailedList
      )}

      <Drawer open={detailedOpen} onOpenChange={setDetailedOpen} direction="bottom">
        <DrawerContent className="p-5 max-h-[85vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-bold text-base text-fg">
              {t("detailedBreakdown")}
              <span className="text-fg-muted font-normal text-xs ml-1.5">
                ({pairDebts.length} {pairDebts.length !== 1 ? t("debts") : t("debt")})
              </span>
            </h3>
          </div>
          {detailedList}
        </DrawerContent>
      </Drawer>

      <CurrencyBalancesPanel simplifiedDebtsByCurrency={simplifiedDebtsByCurrency} />
    </section>
  );
}
