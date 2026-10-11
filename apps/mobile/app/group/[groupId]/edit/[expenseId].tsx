import { Stack, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Alert, Pressable, StyleSheet } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { ExpenseForm } from "@/features/expenses/expense-form";
import {
  useDeleteExpense,
  useGroupDetail,
  useGroupExpenses,
  useUpdateExpense,
} from "@/features/expenses/hooks";

export default function EditExpenseScreen() {
  const { groupId, expenseId } = useLocalSearchParams<{ groupId: string; expenseId: string }>();
  const detail = useGroupDetail(groupId);
  const expenses = useGroupExpenses(groupId);
  const updateExpense = useUpdateExpense(groupId);
  const deleteExpense = useDeleteExpense(groupId);

  const expense = expenses.data?.expenses.find((e) => e.id === expenseId);
  const loading = detail.isPending || expenses.isPending;

  function confirmDelete() {
    Alert.alert("Eliminar gasto", "¿Seguro que quieres eliminar este gasto?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: () => deleteExpense.mutate(expenseId, { onSuccess: () => router.back() }),
      },
    ]);
  }

  return (
    <ThemedView style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: "Editar gasto",
          headerRight: () =>
            expense ? (
              <Pressable onPress={confirmDelete} hitSlop={12} disabled={deleteExpense.isPending}>
                <ThemedText style={styles.delete}>Eliminar</ThemedText>
              </Pressable>
            ) : null,
        }}
      />

      {loading ? (
        <ThemedView style={styles.centered}>
          <ActivityIndicator />
        </ThemedView>
      ) : !detail.data || !expense ? (
        <ThemedView style={styles.centered}>
          <ThemedText style={{ color: "#d93025" }}>No se encontró el gasto.</ThemedText>
        </ThemedView>
      ) : (
        <ExpenseForm
          groupId={groupId}
          members={detail.data.members}
          currentMemberId={detail.data.currentMemberId}
          initial={expense}
          submitLabel="Guardar cambios"
          submitting={updateExpense.isPending}
          onSubmit={(input) =>
            updateExpense.mutate({ ...input, expenseId }, { onSuccess: () => router.back() })
          }
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  delete: { color: "#d93025", fontWeight: "600" },
});
