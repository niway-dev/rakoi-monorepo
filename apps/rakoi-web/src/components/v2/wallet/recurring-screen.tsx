import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import type { GroupRecurringRow, RecurringBillRow } from "@rakoi/api-contract";
import { Button, Skeleton } from "@rakoi/web-ui/v2";
import {
  groupRecurringOptions,
  walletBillsOptions,
  walletMonthOptions,
} from "@/hooks/use-wallet-dashboard";
import { useAddSheet } from "../add/use-add-sheet";
import { LoadFailure } from "../group/load-failure";
import { AmountCard } from "../primitives/amount-card";
import { SectionHeader } from "../primitives/section-header";
import { formatShellMoney, splitShellMoney } from "../shell/money";
import { pageStyles } from "./page-styles";
import {
  activeCount,
  countsMonthly,
  recurringTotals,
  type RecurringTotal,
} from "./recurring-model";
import { ComingUp, NormalMonth } from "./recurring-side";
import { RecurringTable } from "./recurring-table";
import { useDays } from "./use-days";
import { WalletHeader } from "./wallet-header";

const styles = stylex.create({
  add: {
    height: 44,
    width: 44,
  },
  empty: {
    margin: 0,
    paddingBlockStart: 16,
  },
  hint: {
    margin: 0,
    paddingBlockStart: 4,
  },
  failure: {
    paddingBlockEnd: 16,
  },
});

/** What repeats: my recurring bills, and my share of what repeats in my groups. */
export function RecurringScreen() {
  const t = useTranslations("walletRecurring");
  const { today } = useDays();
  const bills = useQuery(walletBillsOptions());
  const shares = useQuery(groupRecurringOptions());
  const hydrated = useHydrated();
  const list = bills.data?.data;
  const shared = shares.data?.data;

  return (
    <div {...stylex.props(pageStyles.root)}>
      <WalletHeader tab="recurring" />

      {/* Both are waited for, so the totals do not jump. As on the month, a
          failure only shows once the page has hydrated. */}
      {bills.isPending || shares.isPending || ((!list || !shared) && !hydrated) ? (
        <div role="status" aria-label={t("loading")} {...stylex.props(pageStyles.loading)}>
          <Skeleton style={pageStyles.loadingCard} />
          <Skeleton style={pageStyles.loadingRows} />
        </div>
      ) : !list ? (
        <LoadFailure message={t("loadFailed")} onRetry={() => void bills.refetch()} />
      ) : (
        <Recurring
          bills={list}
          shares={shared ?? []}
          today={today}
          onRetryShares={shared ? undefined : () => void shares.refetch()}
        />
      )}
    </div>
  );
}

function Recurring({
  bills,
  shares,
  today,
  onRetryShares,
}: {
  bills: RecurringBillRow[];
  shares: GroupRecurringRow[];
  today: string;
  /** Set when the shares did not load. */
  onRetryShares: (() => void) | undefined;
}) {
  const t = useTranslations("walletRecurring");
  const addSheet = useAddSheet();
  const dashboard = useQuery(walletMonthOptions(today.slice(0, 7)));
  const totals = recurringTotals(bills, shares);
  const empty = bills.length === 0 && shares.length === 0;

  return (
    <>
      {onRetryShares && (
        <div {...stylex.props(styles.failure)}>
          <LoadFailure message={t("sharesFailed")} onRetry={onRetryShares} />
        </div>
      )}
      <TotalsCard totals={totals} count={activeCount(bills, shares)} />
      <div {...stylex.props(pageStyles.columns)}>
        <section {...stylex.props(pageStyles.main)}>
          <SectionHeader
            title={t("goingOut")}
            focusKey="recurring"
            action={
              <Button
                variant="secondary"
                style={styles.add}
                aria-label={t("add")}
                aria-haspopup="dialog"
                data-testid="new-bill-button"
                onClick={addSheet.showRepeating}
              >
                <Plus size={18} aria-hidden="true" />
              </Button>
            }
          />
          {!empty ? (
            <RecurringTable bills={bills} shares={shares} onEdit={addSheet.edit} />
          ) : (
            // Without the shares there is no telling that nothing repeats.
            !onRetryShares && (
              <>
                <p {...stylex.props(styles.empty)}>{t("empty")}</p>
                <p {...stylex.props(styles.hint)}>{t("emptyHint")}</p>
              </>
            )
          )}
        </section>
        <div {...stylex.props(pageStyles.side)}>
          {shares.some(countsMonthly) && <NormalMonth totals={totals} />}
          <ComingUp
            bills={bills}
            month={dashboard.data?.data}
            today={today}
            onRetry={dashboard.isError ? () => void dashboard.refetch() : undefined}
          />
        </div>
      </div>
    </>
  );
}

/** What repeats in a month, in each currency on its own. */
function TotalsCard({ totals, count }: { totals: RecurringTotal[]; count: number }) {
  const t = useTranslations("walletRecurring");
  const [first, ...more] = totals.map(({ currency, perMonth }) => ({
    label: t("perMonth"),
    ...splitShellMoney(perMonth, currency),
  }));
  const yearly = totals
    .map(({ currency, perYear }) => formatShellMoney(perYear, currency))
    .join(" · ");

  return (
    <AmountCard
      {...first!}
      more={more}
      footerStart={t("perYear", { amount: yearly })}
      footerEnd={t(count === 1 ? "activeOne" : "activeMany", { count: String(count) })}
    />
  );
}
