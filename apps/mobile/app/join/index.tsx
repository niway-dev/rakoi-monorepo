import { Stack, router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { extractInviteCode } from "@/features/invites/invite-code";
import { useThemeColor } from "@/hooks/use-theme-color";

/** Enter (or paste) an invite code/link, then go to the preview screen. */
export default function JoinByCodeScreen() {
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");
  const text = useThemeColor({}, "text");

  function handleContinue() {
    const code = extractInviteCode(input);
    if (!code) {
      setError("Código inválido. Son 8 caracteres (o pega el enlace de invitación).");
      return;
    }
    setError(null);
    router.push(`/join/${code}`);
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: "Unirse a un grupo" }} />
      <ThemedText>Ingresa el código o pega el enlace que te compartieron.</ThemedText>
      <TextInput
        value={input}
        onChangeText={setInput}
        placeholder="ABCD2345"
        placeholderTextColor={icon}
        autoCapitalize="characters"
        autoCorrect={false}
        onSubmitEditing={handleContinue}
        returnKeyType="go"
        style={[styles.input, { color: text, borderColor: icon }]}
      />
      {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
      <Pressable onPress={handleContinue} style={[styles.primary, { backgroundColor: tint }]}>
        <ThemedText style={styles.primaryText}>Continuar</ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 20,
    letterSpacing: 3,
  },
  error: { color: "#d93025" },
  primary: { borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 8 },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
