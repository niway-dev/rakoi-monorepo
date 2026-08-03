import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, TextInput, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useThemeColor } from "@/hooks/use-theme-color";
import { centsToInput, formatAmount, parseAmountToCents } from "@/lib/format";
import { useSettleDebt } from "./hooks";
import type { SimplifiedDebt } from "./types";

const METHOD_LABELS: Record<string, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Efectivo",
  [PAYMENT_METHODS.TRANSFER]: "Transferencia",
  [PAYMENT_METHODS.OTHER]: "Otro",
};
const METHODS = Object.values(PAYMENT_METHODS);

interface SettleDebtSheetProps {
  groupId: string;
  debt: SimplifiedDebt;
  currencyCode: string;
  onClose: () => void;
}

/** Bottom-sheet-style modal to record a payment against a simplified debt. */
export function SettleDebtSheet({ groupId, debt, currencyCode, onClose }: SettleDebtSheetProps) {
  const [amount, setAmount] = useState(centsToInput(debt.amount));
  const [method, setMethod] = useState(METHODS[0]!);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const settle = useSettleDebt(groupId);

  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");
  const text = useThemeColor({}, "text");

  function handleConfirm() {
    const payCents = parseAmountToCents(amount);
    if (payCents === null || payCents <= 0) {
      setError("Ingresa un monto válido.");
      return;
    }
    if (payCents > debt.amount) {
      setError(`No puede superar la deuda (${formatAmount(debt.amount, currencyCode)}).`);
      return;
    }
    setError(null);
    settle.mutate(
      {
        groupId,
        debtorId: debt.fromMemberId,
        creditorId: debt.toMemberId,
        debtAmount: debt.amount,
        payAmount: payCents,
        method,
        note: note.trim() || undefined,
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <ThemedView style={styles.sheet}>
        <ThemedText type="subtitle">Registrar pago</ThemedText>
        <ThemedText style={[styles.debtLine, { color: icon }]}>
          {debt.fromName} → {debt.toName} · {formatAmount(debt.amount, currencyCode)}
        </ThemedText>

        <ThemedText type="defaultSemiBold" style={styles.label}>
          Monto a pagar
        </ThemedText>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholderTextColor={icon}
          style={[styles.input, { color: text, borderColor: icon }]}
        />

        <ThemedText type="defaultSemiBold" style={styles.label}>
          Método
        </ThemedText>
        <View style={styles.chips}>
          {METHODS.map((m) => {
            const selected = m === method;
            return (
              <Pressable
                key={m}
                onPress={() => setMethod(m)}
                style={[
                  styles.chip,
                  { borderColor: selected ? tint : icon },
                  selected && { backgroundColor: tint },
                ]}
              >
                <ThemedText style={selected ? styles.chipSelected : undefined}>
                  {METHOD_LABELS[m]}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Nota (opcional)"
          placeholderTextColor={icon}
          style={[styles.input, styles.noteInput, { color: text, borderColor: icon }]}
        />

        {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
        {settle.isError ? (
          <ThemedText style={styles.error}>{(settle.error as Error).message}</ThemedText>
        ) : null}

        <Pressable
          onPress={handleConfirm}
          disabled={settle.isPending}
          style={[styles.confirm, { backgroundColor: tint }, settle.isPending && styles.disabled]}
        >
          <ThemedText style={styles.confirmText}>
            {settle.isPending ? "Registrando…" : "Registrar pago"}
          </ThemedText>
        </Pressable>
        <Pressable onPress={onClose} style={styles.cancel}>
          <ThemedText style={{ color: icon }}>Cancelar</ThemedText>
        </Pressable>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 36,
    gap: 6,
  },
  debtLine: { fontSize: 14, marginBottom: 8 },
  label: { marginTop: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  noteInput: { marginTop: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipSelected: { color: "#fff", fontWeight: "600" },
  error: { color: "#d93025", marginTop: 8 },
  confirm: { marginTop: 20, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  disabled: { opacity: 0.6 },
  confirmText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  cancel: { marginTop: 10, alignItems: "center", paddingVertical: 8 },
});
