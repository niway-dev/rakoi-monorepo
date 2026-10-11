import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useGroupBalances } from "@/features/expenses/hooks";
import { SettleDebtSheet } from "@/features/expenses/settle-debt-sheet";
import type { SimplifiedDebt } from "@/features/expenses/types";
import { useThemeColor } from "@/hooks/use-theme-color";
import { formatAmount, formatNet } from "@/lib/format";

const POSITIVE = "#1e8e3e";
const NEGATIVE = "#d93025";

export default function BalancesScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { data, isPending, isError, error } = useGroupBalances(groupId);
  const [payingDebt, setPayingDebt] = useState<SimplifiedDebt | null>(null);
  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");

  if (isPending) {
    return (
      <ThemedView style={styles.centered}>
        <Stack.Screen options={{ title: "Cuentas" }} />
        <ActivityIndicator />
      </ThemedView>
    );
  }
  if (isError) {
    return (
      <ThemedView style={styles.centered}>
        <Stack.Screen options={{ title: "Cuentas" }} />
        <ThemedText style={{ color: NEGATIVE }}>{(error as Error).message}</ThemedText>
      </ThemedView>
    );
  }

  const { currentMemberId, currencyCode, memberBreakdown, simplifiedDebts } = data;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: "Cuentas" }} />
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="subtitle">Balance por miembro</ThemedText>
        {memberBreakdown.map((m) => (
          <ThemedView key={m.memberId} style={[styles.row, { borderBottomColor: icon }]}>
            <ThemedText type="defaultSemiBold">{m.displayName}</ThemedText>
            <ThemedText style={{ color: m.balance >= 0 ? POSITIVE : NEGATIVE }}>
              {formatNet(m.balance, currencyCode)}
            </ThemedText>
          </ThemedView>
        ))}
        <ThemedText style={[styles.legend, { color: icon }]}>
          Positivo = le deben · Negativo = debe
        </ThemedText>

        <ThemedText type="subtitle" style={styles.section}>
          Deudas simplificadas
        </ThemedText>
        {simplifiedDebts.length === 0 ? (
          <ThemedText style={{ color: icon }}>Todo saldado 🎉</ThemedText>
        ) : (
          simplifiedDebts.map((d, i) => {
            const canPay = d.fromMemberId === currentMemberId || d.toMemberId === currentMemberId;
            return (
              <ThemedView key={`${d.fromMemberId}-${d.toMemberId}-${i}`} style={styles.debt}>
                <View style={styles.debtInfo}>
                  <ThemedText type="defaultSemiBold">
                    {d.fromName} → {d.toName}
                  </ThemedText>
                  <ThemedText style={{ color: icon }}>
                    {formatAmount(d.amount, currencyCode)}
                  </ThemedText>
                </View>
                {canPay ? (
                  <Pressable
                    onPress={() => setPayingDebt(d)}
                    style={[styles.payBtn, { backgroundColor: tint }]}
                  >
                    <ThemedText style={styles.payText}>
                      {d.fromMemberId === currentMemberId ? "Pagar" : "Registrar"}
                    </ThemedText>
                  </Pressable>
                ) : null}
              </ThemedView>
            );
          })
        )}
      </ScrollView>

      {payingDebt ? (
        <SettleDebtSheet
          groupId={groupId}
          debt={payingDebt}
          currencyCode={currencyCode}
          onClose={() => setPayingDebt(null)}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  content: { padding: 16, gap: 8 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  legend: { fontSize: 13, marginTop: 4 },
  section: { marginTop: 24 },
  debt: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    gap: 12,
  },
  debtInfo: { flex: 1, gap: 2 },
  payBtn: { borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8 },
  payText: { color: "#fff", fontWeight: "600" },
});
