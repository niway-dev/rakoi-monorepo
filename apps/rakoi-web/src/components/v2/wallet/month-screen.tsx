import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { LedgerEntryRow } from "@rakoi/api-contract";
import { LEDGER_SYNC_STATUS } from "@rakoi/domain/constants";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Skeleton } from "@rakoi/web-ui/v2";
import { walletMonthOptions } from "@/hooks/use-wallet-dashboard";
import { LoadFailure } from "../group/load-failure";
import { AmountCard } from "../primitives/amount-card";
import { formatShellMoney, splitShellMoney } from "../shell/money";
import { BillsCard } from "./bills-card";
import { monthName, totalsByCurrency, type MovementFilter } from "./month-model";
import { Movements } from "./movements";
import { useDays } from "./use-days";
import { useWalletActions } from "./use-wallet-actions";
import { WalletHeader } from "./wallet-header";

const styles = stylex.create({
  root: {
    color: colors.foreground,
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
    paddingBlockEnd: 40,
    paddingBlockStart: 32,
    paddingInline: "clamp(16px, 10vw, 40px)",
  },
  columns: {
    display: "flex",
    flexWrap: "wrap",
    gap: "28px 48px",
    paddingBlockStart: 28,
  },
  main: {
    flexBasis: 460,
    flexGrow: 999,
    flexShrink: 1,
    minWidth: 0,
  },
  side: {
    flexBasis: 272,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  loading: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  loadingCard: {
    borderRadius: 24,
    height: 170,
    width: "100%",
  },
  loadingRows: {
    height: 240,
    width: "100%",
  },
});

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
    <div {...stylex.props(styles.root)}>
      <WalletHeader tab="month" month={shown} onMonthChange={onMonthChange} />

      {/* The server can fail where the browser then loads, so a failure only
          shows once the page has hydrated: both paint loading first. */}
      {dashboard.isPending || (!data && !hydrated) ? (
        <div role="status" aria-label={t("loading")} {...stylex.props(styles.loading)}>
          <Skeleton style={styles.loadingCard} />
          <Skeleton style={styles.loadingRows} />
        </div>
      ) : !data ? (
        <LoadFailure message={t("loadFailed")} onRetry={() => void dashboard.refetch()} />
      ) : (
        <>
          <LeftCard
            entries={data.recentEntries}
            label={t("left", { month: monthName(shown, locale) })}
          />
          <div {...stylex.props(styles.columns)}>
            <section {...stylex.props(styles.main)}>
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
            <div {...stylex.props(styles.side)}>
              <BillsCard
                pendingBills={data.pendingBills}
                entries={data.recentEntries}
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
function LeftCard({ entries, label }: { entries: LedgerEntryRow[]; label: string }) {
  const t = useTranslations("walletMonth");
  const totals = totalsByCurrency(entries);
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
