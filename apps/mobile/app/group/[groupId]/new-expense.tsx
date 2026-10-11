import { Stack, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { ExpenseForm } from "@/features/expenses/expense-form";
import { useCreateExpense, useGroupDetail } from "@/features/expenses/hooks";

export default function NewExpenseScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { data: detail, isPending, isError, error } = useGroupDetail(groupId);
  const createExpense = useCreateExpense(groupId);

  return (
    <ThemedView style={{ flex: 1 }}>
      <Stack.Screen options={{ title: "Nuevo gasto" }} />
      {isPending ? (
        <ThemedView style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator />
        </ThemedView>
      ) : isError ? (
        <ThemedView style={{ padding: 24 }}>
          <ThemedText style={{ color: "#d93025" }}>{(error as Error).message}</ThemedText>
        </ThemedView>
      ) : (
        <ExpenseForm
          groupId={groupId}
          members={detail.members}
          currentMemberId={detail.currentMemberId}
          submitLabel="Agregar gasto"
          submitting={createExpense.isPending}
          onSubmit={(input) => createExpense.mutate(input, { onSuccess: () => router.back() })}
        />
      )}
    </ThemedView>
  );
}
