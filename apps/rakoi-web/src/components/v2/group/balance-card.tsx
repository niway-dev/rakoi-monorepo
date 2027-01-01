import { useTranslations } from "@rakoi/i18n";
import type { GroupDetailResult } from "@rakoi/api-contract";
import { AmountCard } from "../primitives/amount-card";
import { formatShellMoney, splitShellMoney } from "../shell/money";
import type { MatrixTotals } from "./expense-matrix";

/** What the current member is owed or owes. One figure per currency. */
export function BalanceCard({
  group,
  balances,
  showCurrency,
  totals,
}: {
  group: GroupDetailResult["group"];
  /** The member's balance in every currency of the group, the group's own first. */
  balances: ReadonlyArray<{ currency: string; balance: number }>;
  /** The group spends in more than its own currency, or in another one. */
  showCurrency: boolean;
  totals: ReadonlyArray<MatrixTotals>;
}) {
  const t = useTranslations();
  const open = balances.filter((entry) => entry.balance !== 0);
  const shown = open.length > 0 ? open : balances.slice(0, 1);

  const [first, ...more] = shown.map(({ currency, balance }) => ({
    label: t(balance > 0 ? "shell.owed" : balance < 0 ? "shell.owe" : "shell.settled"),
    ...splitShellMoney(Math.abs(balance), currency),
  }));

  const total = showCurrency
    ? totals.map((entry) => formatShellMoney(entry.total, entry.currency)).join(" + ")
    : formatShellMoney(group.totalExpenses, group.currencyCode);

  return (
    <AmountCard
      {...first!}
      more={more}
      footerStart={t("groupScreen.groupTotal", { total })}
      footerEnd={
        group.expenseCount === 1
          ? t("groupScreen.expenseCountOne")
          : t("groupScreen.expenseCount", { count: String(group.expenseCount) })
      }
    />
  );
}
