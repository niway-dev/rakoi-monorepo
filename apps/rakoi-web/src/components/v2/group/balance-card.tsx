import { useTranslations } from "@rakoi/i18n";
import type { GroupDetailResult } from "@rakoi/api-contract";
import { AmountCard } from "../primitives/amount-card";
import { formatShellMoney, splitShellMoney } from "../shell/money";
import type { MatrixTotals } from "./expense-matrix";

type CurrencyBalance = { memberId: string; currency: string; amountMinor: number };

/** What the current member is owed or owes. One figure per currency. */
export function BalanceCard({
  detail: { group, currentMemberId },
  currencies,
  totals,
  balancesByCurrency,
}: {
  detail: GroupDetailResult;
  currencies: ReadonlyArray<string>;
  totals: ReadonlyArray<MatrixTotals>;
  balancesByCurrency: ReadonlyArray<CurrencyBalance> | undefined;
}) {
  const t = useTranslations();
  const mixed = currencies.length > 1 || currencies[0] !== group.currencyCode;

  const own = mixed
    ? currencies.flatMap((currency) => {
        const balance = balancesByCurrency?.find(
          (entry) => entry.memberId === currentMemberId && entry.currency === currency,
        )?.amountMinor;
        return balance ? [{ currency, balance }] : [];
      })
    : [{ currency: group.currencyCode, balance: group.userBalance }];
  const balances = own.length > 0 ? own : [{ currency: group.currencyCode, balance: 0 }];

  const [first, ...more] = balances.map(({ currency, balance }) => ({
    label: t(balance > 0 ? "shell.owed" : balance < 0 ? "shell.owe" : "shell.settled"),
    ...splitShellMoney(Math.abs(balance), currency),
  }));

  const total = mixed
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
