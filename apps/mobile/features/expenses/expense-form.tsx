import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useThemeColor } from "@/hooks/use-theme-color";
import { centsToInput, parseAmountToCents } from "@/lib/format";
import { buildEvenSplits } from "./split";
import type { CreateExpenseInput, ExpenseRow, GroupMember } from "./types";

interface ExpenseFormProps {
  groupId: string;
  members: GroupMember[];
  currentMemberId: string;
  /** When present, the form is in edit mode and prefills from this expense. */
  initial?: ExpenseRow;
  submitting?: boolean;
  submitLabel: string;
  onSubmit: (input: CreateExpenseInput) => void;
}

/**
 * Create/edit an expense. This first version does an EVEN split across all
 * members with a single payer — the common case. Amounts/extras split UI comes
 * in a follow-up (the API already supports it via `splitType`).
 */
export function ExpenseForm({
  groupId,
  members,
  currentMemberId,
  initial,
  submitting,
  submitLabel,
  onSubmit,
}: ExpenseFormProps) {
  const [description, setDescription] = useState(initial?.description ?? "");
  const [amount, setAmount] = useState(initial ? centsToInput(initial.amount) : "");
  const [payerId, setPayerId] = useState(initial?.paidBy[0]?.memberId ?? currentMemberId);
  const [error, setError] = useState<string | null>(null);

  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");
  const text = useThemeColor({}, "text");

  function handleSubmit() {
    const trimmed = description.trim();
    if (!trimmed) {
      setError("Ponle una descripción al gasto.");
      return;
    }
    const cents = parseAmountToCents(amount);
    if (cents === null || cents <= 0) {
      setError("Ingresa un monto válido mayor a 0.");
      return;
    }
    setError(null);
    onSubmit({
      groupId,
      description: trimmed,
      amount: cents,
      splitType: "even",
      payers: [{ memberId: payerId, amount: cents }],
      splits: buildEvenSplits(
        cents,
        members.map((m) => m.id),
      ),
    });
  }

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="defaultSemiBold">Descripción</ThemedText>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="Ej. Cena, Uber, mercado"
        placeholderTextColor={icon}
        style={[styles.input, { color: text, borderColor: icon }]}
      />

      <ThemedText type="defaultSemiBold" style={styles.label}>
        Monto
      </ThemedText>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        placeholder="0.00"
        placeholderTextColor={icon}
        keyboardType="decimal-pad"
        style={[styles.input, { color: text, borderColor: icon }]}
      />

      <ThemedText type="defaultSemiBold" style={styles.label}>
        Pagado por
      </ThemedText>
      <View style={styles.chips}>
        {members.map((m) => {
          const selected = m.id === payerId;
          return (
            <Pressable
              key={m.id}
              onPress={() => setPayerId(m.id)}
              style={[
                styles.chip,
                { borderColor: selected ? tint : icon },
                selected && { backgroundColor: tint },
              ]}
            >
              <ThemedText style={selected ? styles.chipTextSelected : undefined}>
                {m.displayName}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      <ThemedText style={[styles.hint, { color: icon }]}>
        Se divide en partes iguales entre {members.length}{" "}
        {members.length === 1 ? "miembro" : "miembros"}.
      </ThemedText>

      {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}

      <Pressable
        onPress={handleSubmit}
        disabled={submitting}
        style={[styles.submit, { backgroundColor: tint }, submitting && styles.submitDisabled]}
      >
        <ThemedText style={styles.submitText}>{submitting ? "Guardando…" : submitLabel}</ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  label: { marginTop: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipTextSelected: { color: "#fff", fontWeight: "600" },
  hint: { fontSize: 13, marginTop: 4 },
  error: { color: "#d93025", marginTop: 8 },
  submit: {
    marginTop: 20,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  submitDisabled: { opacity: 0.6 },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
