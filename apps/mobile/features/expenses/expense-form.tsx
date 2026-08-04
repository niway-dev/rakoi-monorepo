import {
  SPLIT_TYPES,
  splitEvenly,
  splitWithExtras,
  validateExtras,
  validateSplitAmounts,
} from "@rakoi/domain/constants";
import type { SplitType } from "@rakoi/domain/constants";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { useThemeColor } from "@/hooks/use-theme-color";
import { centsToInput, parseAmountToCents } from "@/lib/format";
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

const SPLIT_LABELS: Record<SplitType, string> = {
  [SPLIT_TYPES.EVEN]: "Igual",
  [SPLIT_TYPES.AMOUNTS]: "Montos",
  [SPLIT_TYPES.EXTRAS]: "Extras",
};
const SPLIT_MODES: SplitType[] = [SPLIT_TYPES.EVEN, SPLIT_TYPES.AMOUNTS, SPLIT_TYPES.EXTRAS];

function initialSplitMode(initial?: ExpenseRow): SplitType {
  const t = initial?.splitType;
  if (t === SPLIT_TYPES.AMOUNTS || t === SPLIT_TYPES.EXTRAS) return t;
  return SPLIT_TYPES.EVEN;
}

/**
 * Create/edit an expense with the three split models the API/domain support:
 * - **even**: split equally among the selected members.
 * - **amounts**: each member's exact share (must sum to the total).
 * - **extras**: an even shared pool + a per-member extra on top.
 * The split math is the shared `@rakoi/domain` engine — same as the web.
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
  const memberIds = useMemo(() => members.map((m) => m.id), [members]);

  const [description, setDescription] = useState(initial?.description ?? "");
  const [amount, setAmount] = useState(initial ? centsToInput(initial.amount) : "");
  const [payerId, setPayerId] = useState(initial?.paidBy[0]?.memberId ?? currentMemberId);
  const [splitMode, setSplitMode] = useState<SplitType>(() => initialSplitMode(initial));
  const [selected, setSelected] = useState<Set<string>>(() =>
    initial && initialSplitMode(initial) === SPLIT_TYPES.EVEN && initial.splits.length > 0
      ? new Set(initial.splits.map((s) => s.memberId))
      : new Set(memberIds),
  );
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    initial && initialSplitMode(initial) === SPLIT_TYPES.AMOUNTS
      ? Object.fromEntries(initial.splits.map((s) => [s.memberId, centsToInput(s.amount)]))
      : {},
  );
  const [extras, setExtras] = useState<Record<string, string>>(() =>
    initial && initialSplitMode(initial) === SPLIT_TYPES.EXTRAS
      ? Object.fromEntries(
          initial.splits
            .filter((s) => (s.extraAmount ?? 0) > 0)
            .map((s) => [s.memberId, centsToInput(s.extraAmount)]),
        )
      : {},
  );
  const [error, setError] = useState<string | null>(null);

  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");
  const text = useThemeColor({}, "text");

  const cents = parseAmountToCents(amount) ?? 0;

  const amountsCents = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of members) map[m.id] = parseAmountToCents(amounts[m.id] ?? "") ?? 0;
    return map;
  }, [members, amounts]);
  const amountsSum = Object.values(amountsCents).reduce((a, b) => a + b, 0);

  const extrasMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of members) {
      const e = parseAmountToCents(extras[m.id] ?? "") ?? 0;
      if (e > 0) map.set(m.id, e);
    }
    return map;
  }, [members, extras]);
  const totalExtras = Array.from(extrasMap.values()).reduce((a, b) => a + b, 0);

  function buildSplits(): CreateExpenseInput["splits"] {
    if (splitMode === SPLIT_TYPES.AMOUNTS) {
      return members
        .filter((m) => amountsCents[m.id]! > 0)
        .map((m) => ({ memberId: m.id, amount: amountsCents[m.id]! }));
    }
    if (splitMode === SPLIT_TYPES.EXTRAS) {
      return splitWithExtras(cents, memberIds, extrasMap);
    }
    return splitEvenly(
      cents,
      memberIds.filter((id) => selected.has(id)),
    );
  }

  function handleSubmit() {
    const trimmed = description.trim();
    if (!trimmed) return setError("Ponle una descripción al gasto.");
    if (cents <= 0) return setError("Ingresa un monto válido mayor a 0.");

    if (splitMode === SPLIT_TYPES.EVEN && selected.size === 0) {
      return setError("Selecciona al menos un miembro para dividir.");
    }
    if (splitMode === SPLIT_TYPES.AMOUNTS) {
      const check = validateSplitAmounts(cents, Object.values(amountsCents));
      if (!check.valid) {
        return setError(
          check.difference > 0
            ? `Los montos suman ${(check.difference / 100).toFixed(2)} de más.`
            : `Faltan ${(-check.difference / 100).toFixed(2)} por asignar.`,
        );
      }
    }
    if (splitMode === SPLIT_TYPES.EXTRAS && !validateExtras(cents, totalExtras).valid) {
      return setError("Los extras no pueden igualar o superar el total.");
    }

    setError(null);
    onSubmit({
      groupId,
      description: trimmed,
      amount: cents,
      splitType: splitMode,
      payers: [{ memberId: payerId, amount: cents }],
      splits: buildSplits(),
    });
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const remaining = cents - amountsSum;
  const sharedPool = cents - totalExtras;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ThemedText type="defaultSemiBold">Descripción</ThemedText>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="Ej. Cena, Uber, mercado"
        placeholderTextColor={icon}
        style={[styles.input, { color: text, borderColor: icon }]}
      />

      <ThemedText type="defaultSemiBold" style={styles.label}>
        Monto total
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
          const sel = m.id === payerId;
          return (
            <Pressable
              key={m.id}
              onPress={() => setPayerId(m.id)}
              style={[
                styles.chip,
                { borderColor: sel ? tint : icon },
                sel && { backgroundColor: tint },
              ]}
            >
              <ThemedText style={sel ? styles.chipSelected : undefined}>{m.displayName}</ThemedText>
            </Pressable>
          );
        })}
      </View>

      <ThemedText type="defaultSemiBold" style={styles.label}>
        División
      </ThemedText>
      <View style={styles.chips}>
        {SPLIT_MODES.map((mode) => {
          const sel = mode === splitMode;
          return (
            <Pressable
              key={mode}
              onPress={() => setSplitMode(mode)}
              style={[
                styles.chip,
                { borderColor: sel ? tint : icon },
                sel && { backgroundColor: tint },
              ]}
            >
              <ThemedText style={sel ? styles.chipSelected : undefined}>
                {SPLIT_LABELS[mode]}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      {splitMode === SPLIT_TYPES.EVEN ? (
        <View style={styles.splitBox}>
          <ThemedText style={[styles.hint, { color: icon }]}>
            Tocá para incluir/excluir. Se divide igual entre {selected.size}.
          </ThemedText>
          {members.map((m) => {
            const on = selected.has(m.id);
            return (
              <Pressable
                key={m.id}
                onPress={() => toggleSelected(m.id)}
                style={[styles.memberRow, { borderBottomColor: icon }]}
              >
                <ThemedText style={{ color: on ? text : icon }}>{m.displayName}</ThemedText>
                <ThemedText style={{ color: on ? tint : icon }}>{on ? "✓" : "○"}</ThemedText>
              </Pressable>
            );
          })}
        </View>
      ) : splitMode === SPLIT_TYPES.AMOUNTS ? (
        <View style={styles.splitBox}>
          {members.map((m) => (
            <View key={m.id} style={[styles.memberRow, { borderBottomColor: icon }]}>
              <ThemedText>{m.displayName}</ThemedText>
              <TextInput
                value={amounts[m.id] ?? ""}
                onChangeText={(v) => setAmounts((p) => ({ ...p, [m.id]: v }))}
                placeholder="0.00"
                placeholderTextColor={icon}
                keyboardType="decimal-pad"
                style={[styles.memberInput, { color: text, borderColor: icon }]}
              />
            </View>
          ))}
          <ThemedText style={[styles.hint, { color: remaining === 0 ? tint : "#d93025" }]}>
            {remaining === 0
              ? "Cuadra exacto ✓"
              : remaining > 0
                ? `Faltan por asignar: ${(remaining / 100).toFixed(2)}`
                : `Te pasaste: ${(-remaining / 100).toFixed(2)}`}
          </ThemedText>
        </View>
      ) : (
        <View style={styles.splitBox}>
          <ThemedText style={[styles.hint, { color: icon }]}>
            El extra de cada uno sale del total; el resto se divide igual.
          </ThemedText>
          {members.map((m) => (
            <View key={m.id} style={[styles.memberRow, { borderBottomColor: icon }]}>
              <ThemedText>{m.displayName}</ThemedText>
              <TextInput
                value={extras[m.id] ?? ""}
                onChangeText={(v) => setExtras((p) => ({ ...p, [m.id]: v }))}
                placeholder="+0.00"
                placeholderTextColor={icon}
                keyboardType="decimal-pad"
                style={[styles.memberInput, { color: text, borderColor: icon }]}
              />
            </View>
          ))}
          <ThemedText style={[styles.hint, { color: sharedPool > 0 ? icon : "#d93025" }]}>
            Pozo compartido: {(sharedPool / 100).toFixed(2)}
          </ThemedText>
        </View>
      )}

      {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}

      <Pressable
        onPress={handleSubmit}
        disabled={submitting}
        style={[styles.submit, { backgroundColor: tint }, submitting && styles.submitDisabled]}
      >
        <ThemedText style={styles.submitText}>{submitting ? "Guardando…" : submitLabel}</ThemedText>
      </Pressable>
    </ScrollView>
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
  chipSelected: { color: "#fff", fontWeight: "600" },
  splitBox: { marginTop: 8, gap: 2 },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  memberInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 100,
    textAlign: "right",
    fontSize: 16,
  },
  hint: { fontSize: 13, marginTop: 6 },
  error: { color: "#d93025", marginTop: 8 },
  submit: { marginTop: 20, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  submitDisabled: { opacity: 0.6 },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
