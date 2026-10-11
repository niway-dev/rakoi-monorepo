import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useInvitePreview, useJoinGroup } from "@/features/invites/hooks";
import { extractInviteCode } from "@/features/invites/invite-code";
import { useThemeColor } from "@/hooks/use-theme-color";

/**
 * Invite preview + join. Reached from the "Unirse" form or a deep link
 * (`mobile://join/CODE`). Mirrors the web's /join/$inviteCode: optionally claim
 * an offline member so past expenses carry over to the joining user.
 */
export default function JoinGroupScreen() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = extractInviteCode(params.code ?? "");
  const preview = useInvitePreview(code);
  const join = useJoinGroup();
  const [claimId, setClaimId] = useState<string | undefined>(undefined);
  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");

  if (!code) {
    return (
      <ThemedView style={styles.centered}>
        <Stack.Screen options={{ title: "Invitación" }} />
        <ThemedText style={styles.error}>El enlace de invitación no es válido.</ThemedText>
      </ThemedView>
    );
  }
  if (preview.isPending) {
    return (
      <ThemedView style={styles.centered}>
        <Stack.Screen options={{ title: "Invitación" }} />
        <ActivityIndicator />
      </ThemedView>
    );
  }
  if (preview.isError) {
    return (
      <ThemedView style={styles.centered}>
        <Stack.Screen options={{ title: "Invitación" }} />
        <ThemedText style={styles.error}>{(preview.error as Error).message}</ThemedText>
      </ThemedView>
    );
  }

  const { group, userMembershipStatus, offlineMembers } = preview.data;
  const alreadyMember = userMembershipStatus === "active";

  function handleJoin() {
    join.mutate(
      { inviteCode: code!, claimMemberId: claimId },
      { onSuccess: (res) => router.replace(`/group/${res.groupId}`) },
    );
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: "Invitación" }} />
      <ThemedText style={{ color: icon }}>Te invitaron a</ThemedText>
      <ThemedText type="title">{group.name}</ThemedText>
      {group.description ? <ThemedText>{group.description}</ThemedText> : null}
      <ThemedText style={{ color: icon }}>
        {group.memberCount} miembros · {group.currencyCode}
      </ThemedText>

      {!alreadyMember && offlineMembers.length > 0 ? (
        <View style={styles.claim}>
          <ThemedText type="defaultSemiBold">¿Ya te agregaron con otro nombre?</ThemedText>
          <ThemedText style={{ color: icon }}>
            Elige tu nombre para quedarte con tus gastos anteriores (opcional).
          </ThemedText>
          <View style={styles.chips}>
            {offlineMembers.map((m) => {
              const selected = m.id === claimId;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setClaimId(selected ? undefined : m.id)}
                  style={[
                    styles.chip,
                    { borderColor: selected ? tint : icon },
                    selected && { backgroundColor: tint },
                  ]}
                >
                  <ThemedText style={selected ? styles.chipSelected : undefined}>
                    {m.displayName}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {join.isError ? (
        <ThemedText style={styles.error}>{(join.error as Error).message}</ThemedText>
      ) : null}

      {alreadyMember ? (
        <Pressable
          onPress={() => router.replace(`/group/${group.id}`)}
          style={[styles.primary, { backgroundColor: tint }]}
        >
          <ThemedText style={styles.primaryText}>Ya eres miembro · Abrir grupo</ThemedText>
        </Pressable>
      ) : (
        <Pressable
          onPress={handleJoin}
          disabled={join.isPending}
          style={[styles.primary, { backgroundColor: tint }, join.isPending && styles.disabled]}
        >
          <ThemedText style={styles.primaryText}>
            {join.isPending ? "Uniéndote…" : "Unirme al grupo"}
          </ThemedText>
        </Pressable>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 6 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  claim: { marginTop: 20, gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipSelected: { color: "#fff", fontWeight: "600" },
  primary: { marginTop: 28, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  disabled: { opacity: 0.6 },
  error: { color: "#d93025", marginTop: 8 },
});
