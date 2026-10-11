import { Stack, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { ExpenseListItem } from "@/features/expenses/expense-list-item";
import { useGroupDetail, useGroupExpenses } from "@/features/expenses/hooks";
import { useThemeColor } from "@/hooks/use-theme-color";
import { formatAmount } from "@/lib/format";

export default function GroupExpensesScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const detail = useGroupDetail(groupId);
  const { data, isPending, isError, error, refetch, isRefetching } = useGroupExpenses(groupId);
  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");

  const title = detail.data?.group.name ?? "Gastos";

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <Pressable onPress={() => router.push(`/group/${groupId}/new-expense`)} hitSlop={12}>
              <ThemedText style={[styles.add, { color: tint }]}>＋</ThemedText>
            </Pressable>
          ),
        }}
      />

      {isPending ? (
        <ThemedView style={styles.centered}>
          <ActivityIndicator />
        </ThemedView>
      ) : isError ? (
        <ThemedView style={styles.centered}>
          <ThemedText style={styles.error}>{(error as Error).message}</ThemedText>
        </ThemedView>
      ) : (
        <FlatList
          data={data.expenses}
          keyExtractor={(e) => e.id}
          onRefresh={refetch}
          refreshing={isRefetching}
          ListHeaderComponent={
            <ThemedView style={styles.summary}>
              <ThemedText style={{ color: icon }}>Total del grupo</ThemedText>
              <ThemedText type="title">
                {formatAmount(data.totalExpenses, data.currencyCode)}
              </ThemedText>
              <View style={styles.links}>
                <Pressable onPress={() => router.push(`/group/${groupId}/balances`)}>
                  <ThemedText style={{ color: tint }}>Cuentas ›</ThemedText>
                </Pressable>
                <Pressable onPress={() => router.push(`/group/${groupId}/members`)}>
                  <ThemedText style={{ color: tint }}>
                    Miembros{detail.data ? ` (${detail.data.members.length})` : ""} ›
                  </ThemedText>
                </Pressable>
                <Pressable onPress={() => router.push(`/group/${groupId}/invite`)}>
                  <ThemedText style={{ color: tint }}>Invitar ›</ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          }
          ListEmptyComponent={
            <ThemedView style={styles.centered}>
              <ThemedText style={{ color: icon }}>
                Aún no hay gastos. Toca ＋ para agregar el primero.
              </ThemedText>
            </ThemedView>
          }
          renderItem={({ item }) => (
            <ExpenseListItem
              expense={item}
              currencyCode={data.currencyCode}
              onPress={() => router.push(`/group/${groupId}/edit/${item.id}`)}
            />
          )}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { alignItems: "center", justifyContent: "center", padding: 32 },
  summary: { paddingHorizontal: 16, paddingVertical: 16, gap: 2 },
  links: { flexDirection: "row", gap: 20, marginTop: 10 },
  add: { fontSize: 28, fontWeight: "600", paddingHorizontal: 4 },
  error: { color: "#d93025" },
});
