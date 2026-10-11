import { Pressable, StyleSheet } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useThemeColor } from "@/hooks/use-theme-color";
import { formatAmount, formatDate } from "@/lib/format";
import type { ExpenseRow } from "./types";

interface ExpenseListItemProps {
  expense: ExpenseRow;
  currencyCode: string;
  onPress: () => void;
}

export function ExpenseListItem({ expense, currencyCode, onPress }: ExpenseListItemProps) {
  const icon = useThemeColor({}, "icon");
  const paidBy = expense.paidBy.map((p) => p.displayName).join(", ") || "—";

  return (
    <Pressable onPress={onPress}>
      <ThemedView style={[styles.row, { borderBottomColor: icon }]}>
        <ThemedView style={styles.left}>
          <ThemedText type="defaultSemiBold" numberOfLines={1}>
            {expense.description}
          </ThemedText>
          <ThemedText style={[styles.meta, { color: icon }]} numberOfLines={1}>
            {paidBy} · {formatDate(expense.createdAt)}
          </ThemedText>
        </ThemedView>
        <ThemedText type="defaultSemiBold">{formatAmount(expense.amount, currencyCode)}</ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
