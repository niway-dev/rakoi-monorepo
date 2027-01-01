import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { LedgerEntryRow } from "@rakoi/api-contract";
import { LEDGER_SYNC_STATUS } from "@rakoi/domain/constants";
import { Skeleton } from "@rakoi/web-ui/v2";
import { walletMonthOptions } from "@/hooks/use-wallet-dashboard";
import { LoadFailure } from "../group/load-failure";
import { AmountCard } from "../primitives/amount-card";
import { formatShellMoney, splitShellMoney } from "../shell/money";
import { BillsCard } from "./bills-card";
import { currencyTotals, monthName, type CurrencyTotals, type MovementFilter } from "./month-model";
import { Movements } from "./movements";
import { pageStyles } from "./page-styles";
import { useDays } from "./use-days";
import { useWalletActions } from "./use-wallet-actions";
import { WalletHeader } from "./wallet-header";

/** The wallet's month: what is left, what moved and which bills are due. */
export function MonthScreen({
  month,
  onMonthChange,
}: {
  /** The month in the address; without one, the month it is. */
  month?: string;
  onMonthChange: (month: string) => void;
}) {
  const t = useTranslations("walletMonth");
  const { locale } = useLocale();
  const queryClient = useQueryClient();
  const { today, instantDay } = useDays();
  const shown = month ?? today.slice(0, 7);
  const options = walletMonthOptions(shown);
  const dashboard = useQuery(options);
  // Kept here, so it stays while the next month loads.
  const [filter, setFilter] = useState<MovementFilter>("all");
  const data = dashboard.data?.data;
  const actions = useWalletActions();
  const hydrated = useHydrated();

  const ignore = (id: string) =>
    queryClient.setQueryData(options.queryKey, (previous) =>
      previous?.data
        ? {
            ...previous,
            data: {
              ...previous.data,
              recentEntries: previous.data.recentEntries.map((entry: LedgerEntryRow) =>
                entry.id === id ? { ...entry, syncStatus: LEDGER_SYNC_STATUS.SYNCED } : entry,
              ),
            },
          }
        : previous,
    );

  return (
    <div {...stylex.props(pageStyles.root)}>
      <WalletHeader tab="month" month={shown} onMonthChange={onMonthChange} />

      {/* The server can fail where the browser then loads, so a failure only
          shows once the page has hydrated: both paint loading first. */}
      {dashboard.isPending || (!data && !hydrated) ? (
        <div role="status" aria-label={t("loading")} {...stylex.props(pageStyles.loading)}>
          <Skeleton style={pageStyles.loadingCard} />
          <Skeleton style={pageStyles.loadingRows} />
        </div>
      ) : !data ? (
        <LoadFailure message={t("loadFailed")} onRetry={() => void dashboard.refetch()} />
      ) : (
        <>
          <LeftCard
            totals={currencyTotals(data.totalsByCurrency)}
            label={t("left", { month: monthName(shown, locale) })}
          />
          <div {...stylex.props(pageStyles.columns)}>
            <section {...stylex.props(pageStyles.main)}>
              <Movements
                entries={data.recentEntries}
                filter={filter}
                onFilterChange={setFilter}
                month={shown}
                today={today}
                instantDay={instantDay}
                actions={actions}
                onIgnore={ignore}
              />
            </section>
            <div {...stylex.props(pageStyles.side)}>
              <BillsCard
                pendingBills={data.pendingBills}
                paidBills={data.paidBills}
                month={shown}
                today={today}
                instantDay={instantDay}
                actions={actions}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** What is left, in each currency on its own. */
function LeftCard({ totals, label }: { totals: CurrencyTotals[]; label: string }) {
  const t = useTranslations("walletMonth");
  const [first, ...more] = totals.map(({ currency, net }) => {
    const figure = splitShellMoney(Math.abs(net), currency);
    // The sign goes before the currency, as everywhere money is written.
    return { label, ...figure, currency: `${net < 0 ? "-" : ""}${figure.currency}` };
  });
  const moved = (side: "in" | "out") => {
    const some = totals.filter((total) => total[side] !== 0);
    return (some.length > 0 ? some : totals.slice(0, 1))
      .map((total) =>
        t(side === "in" ? "totalIn" : "totalOut", {
          amount: formatShellMoney(total[side], total.currency),
        }),
      )
      .join(" · ");
  };

  return <AmountCard {...first!} more={more} footerStart={moved("in")} footerEnd={moved("out")} />;
}
