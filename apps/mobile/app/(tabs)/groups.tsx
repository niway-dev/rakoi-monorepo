import { router } from "expo-router";
import { ActivityIndicator, FlatList, Pressable, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useGroups } from "@/features/expenses/hooks";
import { useThemeColor } from "@/hooks/use-theme-color";
import { formatAmount } from "@/lib/format";

export default function GroupsScreen() {
  const { data: groups, isPending, isError, error, refetch, isRefetching } = useGroups();
  const icon = useThemeColor({}, "icon");
  const tint = useThemeColor({}, "tint");

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ThemedView style={styles.header}>
        <ThemedText type="title">Grupos</ThemedText>
        <ThemedView style={styles.actions}>
          <Pressable onPress={() => router.push("/join")} hitSlop={12}>
            <ThemedText style={{ color: tint }}>Unirse</ThemedText>
          </Pressable>
          <Pressable onPress={() => router.push("/group/new")} hitSlop={12}>
            <ThemedText style={[styles.add, { color: tint }]}>＋</ThemedText>
          </Pressable>
        </ThemedView>
      </ThemedView>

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
          data={groups}
          keyExtractor={(g) => g.id}
          onRefresh={refetch}
          refreshing={isRefetching}
          ListEmptyComponent={
            <ThemedView style={styles.centered}>
              <ThemedText style={{ color: icon }}>Todavía no tienes grupos.</ThemedText>
            </ThemedView>
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(`/group/${item.id}`)}>
              <ThemedView style={[styles.row, { borderBottomColor: icon }]}>
                <ThemedView style={styles.left}>
                  <ThemedText type="defaultSemiBold">{item.name}</ThemedText>
                  <ThemedText style={[styles.meta, { color: icon }]}>
                    {item.memberCount} miembros · {item.expenseCount} gastos
                  </ThemedText>
                </ThemedView>
                <ThemedText type="defaultSemiBold">
                  {formatAmount(item.totalExpenses, item.currencyCode)}
                </ThemedText>
              </ThemedView>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  actions: { flexDirection: "row", alignItems: "center", gap: 16 },
  add: { fontSize: 28, fontWeight: "600" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  error: { color: "#d93025" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  left: { flex: 1, gap: 2 },
  meta: { fontSize: 13 },
});
