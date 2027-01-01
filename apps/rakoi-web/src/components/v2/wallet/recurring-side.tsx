import { useId } from "react";
import * as stylex from "@stylexjs/stylex";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { RecurringBillRow, WalletDashboardRow } from "@rakoi/api-contract";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { dateLocale } from "@/lib/format";
import { LoadFailure } from "../group/load-failure";
import { formatShellMoney } from "../shell/money";
import { nextDues, type RecurringTotal } from "./recurring-model";

const styles = stylex.create({
  section: {
    paddingBlockEnd: 28,
  },
  title: {
    color: colors.foreground,
    fontFamily: typography.fontSans,
    fontSize: 20,
    margin: 0,
    paddingBlock: 10,
  },
  list: {
    fontVariantNumeric: "tabular-nums",
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  line: {
    alignItems: "center",
    borderBlockEndColor: colors.border,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: 1,
    columnGap: 12,
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    margin: 0,
    paddingBlock: 12,
  },
  total: {
    fontWeight: 700,
  },
  name: {
    flexGrow: 1,
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  date: {
    color: colors.mutedForeground,
    display: "block",
    fontSize: 14,
  },
  figure: {
    fontWeight: 600,
    margin: 0,
  },
});

/** How a month's fixed money splits between my own bills and the groups'. */
export function NormalMonth({ totals }: { totals: RecurringTotal[] }) {
  const t = useTranslations("walletRecurring");
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} {...stylex.props(styles.section)}>
      <h2 id={titleId} {...stylex.props(text.title, styles.title)}>
        {t("normalMonth")}
      </h2>
      {totals.map(({ currency, own, groups, perMonth }) => (
        <dl key={currency} {...stylex.props(styles.list)}>
          {[
            { label: t("own"), amount: own },
            { label: t("groupShares"), amount: groups },
            { label: t("goesOut"), amount: perMonth, total: true },
          ].map(({ label, amount, total }) => (
            <div key={label} {...stylex.props(styles.line, total && styles.total)}>
              <dt>{label}</dt>
              <dd {...stylex.props(styles.figure)}>{formatShellMoney(amount, currency)}</dd>
            </div>
          ))}
        </dl>
      ))}
    </section>
  );
}

/** The next days my own bills fall on. Shares carry no day to show. */
export function ComingUp({
  bills,
  month,
  today,
  onRetry,
}: {
  bills: RecurringBillRow[];
  /** This month's dashboard, which says what is already settled. */
  month: WalletDashboardRow | null | undefined;
  today: string;
  /** Set when that month did not load. */
  onRetry: (() => void) | undefined;
}) {
  const t = useTranslations("walletRecurring");
  const { locale } = useLocale();
  const titleId = useId();
  const dues = month ? nextDues(bills, month, today) : [];
  const longDay = new Intl.DateTimeFormat(dateLocale(locale), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  if (!month && onRetry) {
    return <LoadFailure message={t("comingFailed")} onRetry={onRetry} />;
  }
  if (dues.length === 0) return null;

  return (
    <section aria-labelledby={titleId} {...stylex.props(styles.section)}>
      <h2 id={titleId} {...stylex.props(text.title, styles.title)}>
        {t("comingUp")}
      </h2>
      <ul {...stylex.props(styles.list)}>
        {dues.map((due) => (
          <li key={due.billId} {...stylex.props(styles.line)}>
            <span {...stylex.props(styles.name)}>
              {due.name}
              <span {...stylex.props(styles.date)}>
                {longDay.format(new Date(`${due.day}T00:00:00.000Z`))}
              </span>
            </span>
            <span {...stylex.props(styles.figure)}>
              {formatShellMoney(due.amount, due.currency)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
