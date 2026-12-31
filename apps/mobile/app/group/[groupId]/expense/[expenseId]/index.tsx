import { router, useLocalSearchParams } from "expo-router";
import { Pencil, Trash2 } from "lucide-react-native";
import { useState } from "react";

import { BarRow } from "@/components/marea/bar-row";
import { IconButton } from "@/components/marea/buttons";
import { CardFact, NumberCard } from "@/components/marea/number-card";
import { PageTitle, Screen, SectionHeading, StackHeader } from "@/components/marea/screen";
import { PendingScreen } from "@/components/marea/states";
import { Money } from "@/components/marea/text";
import { DeleteExpenseSheet } from "@/features/expenses/delete-expense-sheet";
import { expenseShares, myShare, payerLabel } from "@/features/expenses/expense-view";
import { useGroupDetail, useGroupExpenses } from "@/features/expenses/hooks";
import { formatDay } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";
import { amountFontSize, formatAmount, splitAmount } from "@/lib/format";
import { shortNames } from "@/lib/names";

export default function ExpenseScreen() {
  const { groupId, expenseId } = useLocalSearchParams<{ groupId: string; expenseId: string }>();
  const detail = useGroupDetail(groupId);
  const balances = useGroupExpenses(groupId);
  const [deleting, setDeleting] = useState(false);
  const refresh = () => Promise.all([detail.refetch(), balances.refetch()]);

  if (!detail.data || !balances.data) {
    const error = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={<StackHeader />}
        error={error ? errorMessage(error, "No pudimos abrir el gasto.") : null}
        onRetry={refresh}
      />
    );
  }
  const expense = balances.data.expenses.find((e) => e.id === expenseId);
  if (!expense) {
    return <PendingScreen header={<StackHeader />} error="Este gasto ya no existe." />;
  }

  const { group, members, currentMemberId } = detail.data;
  const currency = group.currencyCode;
  const names = shortNames(members, currentMemberId);
  const mine = myShare(expense, currentMemberId);

  return (
    <>
      <Screen
        header={
          <StackHeader>
            <IconButton
              icon={Pencil}
              label="Editar gasto"
              onPress={() => router.push(`/group/${groupId}/expense/${expenseId}/edit`)}
            />
            <IconButton icon={Trash2} label="Eliminar gasto" onPress={() => setDeleting(true)} />
          </StackHeader>
        }
        onRefresh={refresh}
      >
        <PageTitle subtitle={`${group.name} · ${formatDay(expense.createdAt)}`}>
          {expense.description}
        </PageTitle>
        <NumberCard
          label="Costó"
          footer={
            <>
              <CardFact>{`Pagó ${payerLabel(expense, names)}`}</CardFact>
              <CardFact>
                {mine > 0 ? `Tu parte · ${formatAmount(mine, currency)}` : "No te toca"}
              </CardFact>
            </>
          }
        >
          <Money
            amount={expense.amount}
            currency={currency}
            size={amountFontSize(splitAmount(expense.amount, currency).value)}
          />
        </NumberCard>

        <SectionHeading>Quién pone qué</SectionHeading>
        {expenseShares(expense, currentMemberId).map((share) => (
          <BarRow
            key={share.memberId}
            name={names[share.memberId] ?? share.displayName}
            caption={
              share.extra > 0 ? `con ${formatAmount(share.extra, currency)} de extra` : undefined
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
