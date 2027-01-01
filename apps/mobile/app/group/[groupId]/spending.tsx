import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";

import { BarRow } from "@/components/marea/bar-row";
import { useI18n } from "@/components/marea/i18n";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { Notice, PendingScreen } from "@/components/marea/states";
import { Caption } from "@/components/marea/text";
import {
  expenseTotalsByCurrency,
  formatCurrencyAmounts,
  spendingByExpense,
} from "@/features/expenses/expense-view";
import { useGroupDetail, useGroupExpenses } from "@/features/expenses/hooks";
import { errorMessage } from "@/lib/error-message";
import { formatAmount } from "@/lib/format";

/** What your share of the group went to. Expenses have no category to group by. */
export default function SpendingScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { t } = useI18n();
  const detail = useGroupDetail(groupId);
  const balances = useGroupExpenses(groupId);
  const refresh = () => Promise.all([detail.refetch(), balances.refetch()]);

  if (!detail.data || !balances.data) {
    const error = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={<StackHeader />}
        error={error ? errorMessage(error, t.spending.loadError, t) : null}
        onRetry={refresh}
      />
    );
  }

  const { group, currentMemberId } = detail.data;
  const { expenses, totalExpenses } = balances.data;
  const currency = group.currencyCode;
  const spending = spendingByExpense(expenses, currentMemberId, currency);
  const cardTotals =
    spending.length > 0
      ? spending.map((section) => ({
          currency: section.currency,
          amountMinor: section.total,
        }))
      : [{ currency, amountMinor: 0 }];
  const [primary, ...others] = cardTotals;
  const totalLabel = formatCurrencyAmounts(
    expenseTotalsByCurrency(group.totalExpensesByCurrency, currency, totalExpenses),
  );

  return (
    <Screen header={<StackHeader />} onRefresh={refresh}>
      <PageTitle subtitle={group.name}>{t.spending.title}</PageTitle>
      <MoneyCard
        amount={primary!.amountMinor}
        currency={primary!.currency}
        label={t.spending.yourShare}
        more={others.map((other) => ({
          label: "",
          amount: other.amountMinor,
          currency: other.currency,
        }))}
        footer={<CardFact>{t.group.total(totalLabel)}</CardFact>}
      />
      <View style={styles.list}>
        {spending.map((section, sectionIndex) => (
          <View key={section.currency} style={sectionIndex > 0 ? styles.nextCurrency : undefined}>
            {spending.length > 1 ? (
              <Caption style={styles.currency}>{section.currency}</Caption>
            ) : null}
            {section.items.map((item, i) => (
              <BarRow
                key={item.id}
                name={item.description}
                amount={formatAmount(item.amount, section.currency)}
                ratio={item.ratio}
                highlight={i === 0}
              />
            ))}
          </View>
        ))}
      </View>
      {spending.length === 0 ? <Notice>{t.spending.empty}</Notice> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingTop: 16 },
  nextCurrency: { paddingTop: 12 },
  currency: { paddingBottom: 4 },
});
