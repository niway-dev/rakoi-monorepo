import { CURRENCY_INFO } from "@rakoi/domain/constants";
import { Stack, router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useCreateGroup } from "@/features/expenses/hooks";
import { useThemeColor } from "@/hooks/use-theme-color";

const CURRENCIES = Object.keys(CURRENCY_INFO);

export default function NewGroupScreen() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [currencyCode, setCurrencyCode] = useState(CURRENCIES[0]!);
  const [error, setError] = useState<string | null>(null);
  const createGroup = useCreateGroup();

  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");
  const text = useThemeColor({}, "text");

  function handleSubmit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Ponle un nombre al grupo.");
      return;
    }
    setError(null);
    createGroup.mutate(
      { name: trimmed, description: description.trim() || undefined, currencyCode },
      { onSuccess: (group) => router.replace(`/group/${group.id}`) },
    );
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: "Nuevo grupo" }} />

      <ThemedText type="defaultSemiBold">Nombre</ThemedText>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Ej. Viaje a Japón"
        placeholderTextColor={icon}
        style={[styles.input, { color: text, borderColor: icon }]}
      />

      <ThemedText type="defaultSemiBold" style={styles.label}>
        Descripción (opcional)
      </ThemedText>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="Para qué es este grupo"
        placeholderTextColor={icon}
        style={[styles.input, { color: text, borderColor: icon }]}
      />

      <ThemedText type="defaultSemiBold" style={styles.label}>
        Moneda
      </ThemedText>
      <View style={styles.chips}>
        {CURRENCIES.map((code) => {
          const selected = code === currencyCode;
          return (
            <Pressable
              key={code}
              onPress={() => setCurrencyCode(code)}
              style={[
                styles.chip,
                { borderColor: selected ? tint : icon },
                selected && { backgroundColor: tint },
              ]}
            >
              <ThemedText style={selected ? styles.chipTextSelected : undefined}>{code}</ThemedText>
            </Pressable>
          );
        })}
      </View>

      {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
      {createGroup.isError ? (
        <ThemedText style={styles.error}>{(createGroup.error as Error).message}</ThemedText>
      ) : null}

      <Pressable
        onPress={handleSubmit}
        disabled={createGroup.isPending}
        style={[styles.submit, { backgroundColor: tint }, createGroup.isPending && styles.disabled]}
      >
        <ThemedText style={styles.submitText}>
          {createGroup.isPending ? "Creando…" : "Crear grupo"}
        </ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 8 },
  label: { marginTop: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  chipTextSelected: { color: "#fff", fontWeight: "600" },
  error: { color: "#d93025", marginTop: 8 },
  submit: { marginTop: 20, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  disabled: { opacity: 0.6 },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
