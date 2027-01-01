import { router, useLocalSearchParams } from "expo-router";
import { Pencil, Trash2 } from "lucide-react-native";
import { useState } from "react";

import { BarRow } from "@/components/marea/bar-row";
import { IconButton } from "@/components/marea/buttons";
import { useI18n } from "@/components/marea/i18n";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { PageTitle, Screen, SectionHeading, StackHeader } from "@/components/marea/screen";
import { PendingScreen } from "@/components/marea/states";
import { DeleteExpenseSheet } from "@/features/expenses/delete-expense-sheet";
import {
  expenseCurrency,
  expenseShares,
  myShare,
  paidBySentence,
} from "@/features/expenses/expense-view";
import { useGroupDetail, useGroupExpenses } from "@/features/expenses/hooks";
import { formatDay } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";
import { formatAmount } from "@/lib/format";
import { shortNames } from "@/lib/names";

export default function ExpenseScreen() {
  const { groupId, expenseId } = useLocalSearchParams<{ groupId: string; expenseId: string }>();
  const { locale, t } = useI18n();
  const detail = useGroupDetail(groupId);
  const balances = useGroupExpenses(groupId);
  const [deleting, setDeleting] = useState(false);
  const refresh = () => Promise.all([detail.refetch(), balances.refetch()]);

  if (!detail.data || !balances.data) {
    const error = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={<StackHeader />}
        error={error ? errorMessage(error, t.expense.loadError, t) : null}
        onRetry={refresh}
      />
    );
  }
  const expense = balances.data.expenses.find((e) => e.id === expenseId);
  if (!expense) {
    return <PendingScreen header={<StackHeader />} error={t.expense.gone} />;
  }

  const { group, members, currentMemberId } = detail.data;
  const currency = expenseCurrency(expense, group.currencyCode);
  const names = shortNames(members, currentMemberId, t);
  const mine = myShare(expense, currentMemberId);

  return (
    <>
      <Screen
        header={
          <StackHeader>
            <IconButton
              icon={Pencil}
              label={t.common.editExpense}
              onPress={() => router.push(`/group/${groupId}/expense/${expenseId}/edit`)}
            />
            <IconButton
              icon={Trash2}
              label={t.common.deleteExpense}
              onPress={() => setDeleting(true)}
            />
          </StackHeader>
        }
        onRefresh={refresh}
      >
        <PageTitle subtitle={`${group.name} · ${formatDay(expense.createdAt, locale)}`}>
          {expense.description}
        </PageTitle>
        <MoneyCard
          amount={expense.amount}
          currency={currency}
          label={t.expense.cost}
          footer={
            <>
              <CardFact>{paidBySentence(expense.paidBy, names, currentMemberId, t)}</CardFact>
              <CardFact>
                {mine > 0
                  ? t.expense.yourShare(formatAmount(mine, currency))
                  : t.group.notYourShare}
              </CardFact>
            </>
          }
        />

        <SectionHeading>{t.expense.whoPutsIn}</SectionHeading>
        {expenseShares(expense, currentMemberId).map((share) => (
          <BarRow
            key={share.memberId}
            name={names[share.memberId] ?? share.displayName}
            caption={
              share.extra > 0 ? t.expense.extra(formatAmount(share.extra, currency)) : undefined
            }
            amount={formatAmount(share.amount, currency)}
            ratio={share.ratio}
            highlight={share.memberId === currentMemberId}
          />
        ))}
      </Screen>
      {deleting ? (
        <DeleteExpenseSheet
          groupId={groupId}
          expense={expense}
          onClose={() => setDeleting(false)}
        />
      ) : null}
    </>
  );
}
