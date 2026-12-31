import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { useI18n } from "@/components/marea/i18n";
import { StackHeader, goBack } from "@/components/marea/screen";
import { PendingScreen } from "@/components/marea/states";
import { DeleteExpenseSheet } from "@/features/expenses/delete-expense-sheet";
import { ExpenseForm } from "@/features/expenses/expense-form";
import { useGroupDetail, useGroupExpenses, useUpdateExpense } from "@/features/expenses/hooks";
import { errorMessage } from "@/lib/error-message";

export default function EditExpenseScreen() {
  const { groupId, expenseId } = useLocalSearchParams<{ groupId: string; expenseId: string }>();
  const { t } = useI18n();
  const detail = useGroupDetail(groupId);
  const balances = useGroupExpenses(groupId);
  const updateExpense = useUpdateExpense(groupId);
  const [deleting, setDeleting] = useState(false);
  const header = <StackHeader close title="Editar gasto" />;

  if (!detail.data || !balances.data) {
    const error = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={header}
        error={error ? errorMessage(error, "No pudimos abrir el gasto.", t) : null}
        onRetry={() => Promise.all([detail.refetch(), balances.refetch()])}
      />
    );
  }
  const expense = balances.data.expenses.find((e) => e.id === expenseId);
  if (!expense) return <PendingScreen header={header} error="Este gasto ya no existe." />;

  return (
    <>
      <ExpenseForm
        detail={detail.data}
        initial={expense}
        submitting={updateExpense.isPending}
        submitError={
          updateExpense.isError
            ? errorMessage(
                updateExpense.error,
                "No pudimos guardar los cambios. Inténtalo otra vez.",
                t,
              )
            : null
        }
        onSubmit={(input) => updateExpense.mutate({ ...input, expenseId }, { onSuccess: goBack })}
        onDelete={() => setDeleting(true)}
      />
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
