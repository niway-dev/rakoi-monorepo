import { router } from "expo-router";

import { ConfirmSheet } from "@/components/marea/sheet";
import { useI18n } from "@/components/marea/i18n";
import { errorMessage } from "@/lib/error-message";
import { useDeleteExpense } from "./hooks";
import type { ExpenseRow } from "./types";

/** Confirms the deletion and goes back to the group, past the expense's own screens. */
export function DeleteExpenseSheet({
  groupId,
  expense,
  onClose,
}: {
  groupId: string;
  expense: ExpenseRow;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const deleteExpense = useDeleteExpense(groupId);
  return (
    <ConfirmSheet
      title={`¿Eliminar ${expense.description}?`}
      body="Las cuentas del grupo se calcularán otra vez sin este gasto. No se puede deshacer."
      confirm="Eliminar gasto"
      loading={deleteExpense.isPending}
      error={
        deleteExpense.isError
          ? errorMessage(
              deleteExpense.error,
              "No pudimos eliminar el gasto. Inténtalo otra vez.",
              t,
            )
          : null
      }
      onConfirm={() =>
        deleteExpense.mutate(expense.id, {
          onSuccess: () => {
            onClose();
            // Opened from Actividad there is no group screen to go back to, and
            // the first call keeps the deleted expense from staying under it.
            router.dismissTo(`/group/${groupId}/expense/${expense.id}`);
            router.dismissTo(`/group/${groupId}`);
          },
        })
      }
      onClose={onClose}
    />
  );
}
