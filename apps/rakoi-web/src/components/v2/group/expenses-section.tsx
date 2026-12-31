import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button, Skeleton } from "@rakoi/web-ui/v2";
import { SectionHeader } from "../primitives/section-header";
import { SegmentedControl, SegmentedPanel } from "../primitives/segmented-control";
import { formatShellMoney } from "../shell/money";
import { explainBalance, type ExpenseMatrix } from "./expense-matrix";
import { ByPersonTable, MyShareTable } from "./expense-tables";
import { LoadFailure } from "./load-failure";

/** How many expenses "My share" shows before asking. */
const LATEST = 5;

export type ExpensesView = "mine" | "person";

const styles = stylex.create({
  summary: {
    color: colors.mutedForeground,
    fontSize: 16,
    marginBlockEnd: 0,
    marginBlockStart: 20,
  },
  empty: {
    color: colors.mutedForeground,
    margin: 0,
  },
  seeAll: {
    color: brand.textAccent,
    fontWeight: 600,
    minHeight: 44,
    paddingInline: 0,
  },
  loading: {
    height: 240,
    width: "100%",
  },
});

export function ExpensesSection({
  groupId,
  matrix,
  status,
  onRetry,
  view,
  onViewChange,
  currentMemberId,
  names,
  showCurrency,
  balanceIn,
}: {
  groupId: string;
  matrix: ExpenseMatrix;
  status: "loading" | "failed" | "ready";
  onRetry: () => void;
  view: ExpensesView;
  onViewChange: (view: ExpensesView) => void;
  currentMemberId: string;
  names: ReadonlyMap<string, string>;
  /** Name the currency beside every figure. */
  showCurrency: boolean;
  /** The current member's balance in a currency, payments included; `null` if unknown. */
  balanceIn: (currency: string) => number | null;
}) {
  const t = useTranslations("groupScreen");
  const [showAll, setShowAll] = useState(false);
  const title = <SectionHeader title={t("expenses")} />;

  if (status === "loading") {
    return (
      <>
        {title}
        <Skeleton style={styles.loading} />
      </>
    );
  }
  if (status === "failed") {
    return (
      <>
        {title}
        <LoadFailure message={t("expensesFailed")} onRetry={onRetry} />
      </>
    );
  }
  if (matrix.rows.length === 0) {
    return (
      <>
        {title}
        <p {...stylex.props(styles.empty)}>{t("noExpenses")}</p>
      </>
    );
  }

  const me = matrix.columns.findIndex((column) => column.isCurrentUser);

  return (
    <SegmentedControl<ExpensesView>
      label={t("viewLabel")}
      value={view}
      onValueChange={onViewChange}
      options={[
        { value: "mine", label: t("viewMine") },
        { value: "person", label: t("viewPeople") },
      ]}
      renderList={(list) => <SectionHeader title={t("expenses")} action={list} />}
    >
      <SegmentedPanel value="mine">
        <MyShareTable
          groupId={groupId}
          rows={showAll ? matrix.rows : matrix.rows.slice(0, LATEST)}
          currentMemberId={currentMemberId}
          names={names}
        />
        {!showAll && matrix.rows.length > LATEST && (
          <Button variant="link" style={styles.seeAll} onClick={() => setShowAll(true)}>
            {t("seeAll", { count: String(matrix.rows.length) })}
          </Button>
        )}
      </SegmentedPanel>
      {/* Every expense, so that the columns add up to the totals under them. */}
      <SegmentedPanel value="person">
        <ByPersonTable
          groupId={groupId}
          matrix={matrix}
          names={names}
          showCurrency={showCurrency}
        />
        {me >= 0 &&
          matrix.totals.map(({ currency, paid, shares }) => {
            const known = balanceIn(currency);
            if (known === null) return null;
            const { balance, payments, ...spent } = explainBalance({
              paid: paid[me]!,
              share: shares[me]!,
              balance: known,
            });
            const money = (amountMinor: number) =>
              formatShellMoney(Math.abs(amountMinor), currency);

            return (
              <p key={currency} {...stylex.props(styles.summary)}>
                {[
                  t("youPaid", { paid: money(spent.paid), share: money(spent.share) }),
                  payments > 0 ? t("paidBack", { amount: money(payments) }) : null,
                  payments < 0 ? t("gotBack", { amount: money(payments) }) : null,
                  balance > 0
                    ? t("soOwed", { amount: money(balance) })
                    : balance < 0
                      ? t("soOwe", { amount: money(balance) })
                      : t("soSettled"),
                ]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            );
          })}
      </SegmentedPanel>
    </SegmentedControl>
  );
}
