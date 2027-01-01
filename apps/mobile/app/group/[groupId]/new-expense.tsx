import { useLocalSearchParams } from "expo-router";

import { useI18n } from "@/components/marea/i18n";
import { StackHeader, goBack } from "@/components/marea/screen";
import { PendingScreen } from "@/components/marea/states";
import { ExpenseForm } from "@/features/expenses/expense-form";
import { useCreateExpense, useGroupDetail } from "@/features/expenses/hooks";
import { errorMessage } from "@/lib/error-message";

export default function NewExpenseScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { t } = useI18n();
  const detail = useGroupDetail(groupId);
  const createExpense = useCreateExpense(groupId);

  if (!detail.data) {
    return (
      <PendingScreen
        header={<StackHeader close title="Nuevo gasto" />}
        error={detail.isError ? errorMessage(detail.error, "No pudimos abrir el grupo.", t) : null}
        onRetry={detail.refetch}
      />
    );
  }
  return (
    <ExpenseForm
      detail={detail.data}
      refreshing={detail.isFetching}
      submitting={createExpense.isPending}
      submitError={
        createExpense.isError
          ? errorMessage(createExpense.error, "No pudimos guardar el gasto. Inténtalo otra vez.", t)
          : null
      }
      onSubmit={(input) => createExpense.mutate(input, { onSuccess: goBack })}
    />
  );
}
