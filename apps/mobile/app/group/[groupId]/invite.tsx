import { Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useGroupDetail } from "@/features/expenses/hooks";
import { useRegenerateInvite } from "@/features/invites/hooks";
import { buildInviteMessage } from "@/features/invites/invite-code";
import { useThemeColor } from "@/hooks/use-theme-color";

export default function GroupInviteScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { data, isPending, isError, error } = useGroupDetail(groupId);
  const regenerate = useRegenerateInvite(groupId);
  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");

  if (isPending) {
    return (
      <ThemedView style={styles.centered}>
        <Stack.Screen options={{ title: "Invitar" }} />
        <ActivityIndicator />
      </ThemedView>
    );
  }
  if (isError) {
    return (
      <ThemedView style={styles.centered}>
        <Stack.Screen options={{ title: "Invitar" }} />
        <ThemedText style={styles.error}>{(error as Error).message}</ThemedText>
      </ThemedView>
    );
  }

  const { group } = data;
  const code = group.inviteCode;

  function handleShare() {
    if (!code) return;
    void Share.share({ message: buildInviteMessage(group.name, code) });
  }

  function confirmRegenerate() {
    Alert.alert(
      "Generar código nuevo",
      "El código actual dejará de funcionar. ¿Continuar?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Generar",
          style: "destructive",
          onPress: () =>
            regenerate.mutate(undefined, {
              onError: (e) => Alert.alert("Error", (e as Error).message),
            }),
        },
      ],
    );
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: "Invitar" }} />
      <ThemedText style={{ color: icon }}>Código de invitación</ThemedText>
      <ThemedText type="title" style={styles.code} selectable>
        {code ?? "—"}
      </ThemedText>
      {group.inviteMaxUses !== null ? (
        <ThemedText style={{ color: icon }}>
          Usos: {group.inviteUseCount}/{group.inviteMaxUses}
        </ThemedText>
      ) : null}
      {group.inviteExpiresAt ? (
        <ThemedText style={{ color: icon }}>
          Vence: {new Date(group.inviteExpiresAt).toLocaleDateString("es-PE")}
        </ThemedText>
      ) : null}

      <Pressable
        onPress={handleShare}
        disabled={!code}
        style={[styles.primary, { backgroundColor: tint }, !code && styles.disabled]}
      >
        <ThemedText style={styles.primaryText}>Compartir invitación</ThemedText>
      </Pressable>
      <Pressable onPress={confirmRegenerate} disabled={regenerate.isPending} style={styles.secondary}>
        <ThemedText style={{ color: tint }}>
          {regenerate.isPending ? "Generando…" : "Generar código nuevo"}
        </ThemedText>
      </Pressable>
      <ThemedText style={[styles.hint, { color: icon }]}>
        Tus amigos pueden abrir el enlace o ingresar el código en Grupos → Unirse.
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 8, alignItems: "center" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  code: { letterSpacing: 4, marginVertical: 8 },
  primary: {
    marginTop: 24,
    borderRadius: 12,
    paddingVertical: 14,
    alignSelf: "stretch",
    alignItems: "center",
  },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  secondary: { paddingVertical: 12 },
  disabled: { opacity: 0.6 },
  hint: { fontSize: 13, textAlign: "center", marginTop: 8 },
  error: { color: "#d93025" },
});
