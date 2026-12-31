import { router, useLocalSearchParams } from "expo-router";

import { useI18n } from "@/components/marea/i18n";
import { StackHeader, goBack } from "@/components/marea/screen";
import { PendingScreen } from "@/components/marea/states";
import { expenseDraftFromParams } from "@/features/expenses/build-expense-input";
import { ExpenseForm } from "@/features/expenses/expense-form";
import { useCreateExpense, useGroupDetail } from "@/features/expenses/hooks";
import { errorMessage } from "@/lib/error-message";
import { currencyExponent } from "@/lib/format";

export default function NewExpenseScreen() {
  const params = useLocalSearchParams<{
    groupId: string;
    amount?: string;
    description?: string;
    fromAdd?: string;
  }>();
  const { groupId } = params;
  const fromAdd = params.fromAdd === "1";
  const { t } = useI18n();
  const detail = useGroupDetail(groupId);
  const createExpense = useCreateExpense(groupId);

  if (!detail.data) {
    return (
      <PendingScreen
        header={<StackHeader close title={t.common.newExpense} />}
        error={detail.isError ? errorMessage(detail.error, t.group.openError, t) : null}
        onRetry={detail.refetch}
      />
    );
  }
  const draft = expenseDraftFromParams(params, currencyExponent(detail.data.group.currencyCode));
  function saved() {
    // Coming from Agregar, close it too and return to where the person started.
    if (fromAdd && router.canDismiss()) router.dismiss(2);
    else goBack();
  }

  return (
    <ExpenseForm
      detail={detail.data}
      draft={draft}
      refreshing={detail.isFetching}
      submitting={createExpense.isPending}
      submitError={
        createExpense.isError ? errorMessage(createExpense.error, t.expense.saveError, t) : null
      }
      onSubmit={(input) => createExpense.mutate(input, { onSuccess: saved })}
    />
  );
}
