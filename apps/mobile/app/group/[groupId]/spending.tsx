import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";

import { BarRow } from "@/components/marea/bar-row";
import { CardFact, NumberCard } from "@/components/marea/number-card";
import { PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { Notice, PendingScreen } from "@/components/marea/states";
import { Money } from "@/components/marea/text";
import { spendingByExpense } from "@/features/expenses/expense-view";
import { useGroupDetail, useGroupExpenses } from "@/features/expenses/hooks";
import { errorMessage } from "@/lib/error-message";
import { amountFontSize, formatAmount, splitAmount } from "@/lib/format";

/** What your share of the group went to. Expenses have no category to group by. */
export default function SpendingScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const detail = useGroupDetail(groupId);
  const balances = useGroupExpenses(groupId);
  const refresh = () => Promise.all([detail.refetch(), balances.refetch()]);

  if (!detail.data || !balances.data) {
    const error = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={<StackHeader />}
        error={error ? errorMessage(error, "No pudimos traer los gastos.") : null}
        onRetry={refresh}
      />
    );
  }

  const { group, currentMemberId } = detail.data;
  const { expenses, totalExpenses } = balances.data;
  const currency = group.currencyCode;
  const { total, items } = spendingByExpense(expenses, currentMemberId);

  return (
    <Screen header={<StackHeader />} onRefresh={refresh}>
      <PageTitle subtitle={group.name}>En qué se fue</PageTitle>
      <NumberCard
        label="Tu parte"
        footer={<CardFact>{`Total del grupo · ${formatAmount(totalExpenses, currency)}`}</CardFact>}
      >
        <Money
          amount={total}
          currency={currency}
          size={amountFontSize(splitAmount(total, currency).value)}
        />
      </NumberCard>
      <View style={styles.list}>
        {items.map((item, i) => (
          <BarRow
            key={item.id}
            name={item.description}
            amount={formatAmount(item.amount, currency)}
            ratio={item.ratio}
            highlight={i === 0}
          />
        ))}
      </View>
      {items.length === 0 ? <Notice>Todavía no te toca ningún gasto.</Notice> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { paddingTop: 16 } });
