import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAddOfflineMember, useGroupDetail, useRemoveMember } from "@/features/expenses/hooks";
import { useThemeColor } from "@/hooks/use-theme-color";

export default function GroupMembersScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { data, isPending, isError, error } = useGroupDetail(groupId);
  const addMember = useAddOfflineMember(groupId);
  const removeMember = useRemoveMember(groupId);
  const [name, setName] = useState("");

  const tint = useThemeColor({}, "tint");
  const icon = useThemeColor({}, "icon");
  const text = useThemeColor({}, "text");

  function handleAdd() {
    const trimmed = name.trim();
    if (!trimmed) return;
    addMember.mutate(trimmed, { onSuccess: () => setName("") });
  }

  function confirmRemove(memberId: string, displayName: string) {
    Alert.alert("Quitar miembro", `¿Quitar a ${displayName} del grupo?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Quitar",
        style: "destructive",
        onPress: () => removeMember.mutate(memberId),
      },
    ]);
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: "Miembros" }} />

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
          data={data.members}
          keyExtractor={(m) => m.id}
          ListHeaderComponent={
            <View style={styles.addRow}>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Agregar miembro (nombre)"
                placeholderTextColor={icon}
                onSubmitEditing={handleAdd}
                returnKeyType="done"
                style={[styles.input, { color: text, borderColor: icon }]}
              />
              <Pressable
                onPress={handleAdd}
                disabled={addMember.isPending}
                style={[
                  styles.addBtn,
                  { backgroundColor: tint },
                  addMember.isPending && styles.disabled,
                ]}
              >
                <ThemedText style={styles.addBtnText}>Agregar</ThemedText>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => (
            <ThemedView style={[styles.row, { borderBottomColor: icon }]}>
              <View style={styles.memberInfo}>
                <ThemedText type="defaultSemiBold">{item.displayName}</ThemedText>
                <ThemedText style={[styles.meta, { color: icon }]}>
                  {item.isOffline ? "Offline" : (item.email ?? item.role)}
                </ThemedText>
              </View>
              <Pressable onPress={() => confirmRemove(item.id, item.displayName)} hitSlop={10}>
                <ThemedText style={styles.remove}>Quitar</ThemedText>
              </Pressable>
            </ThemedView>
          )}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  addRow: { flexDirection: "row", gap: 8, padding: 16 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  addBtn: { borderRadius: 10, paddingHorizontal: 16, justifyContent: "center" },
  addBtnText: { color: "#fff", fontWeight: "600" },
  disabled: { opacity: 0.6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  memberInfo: { gap: 2 },
  meta: { fontSize: 13 },
  remove: { color: "#d93025", fontWeight: "600" },
  error: { color: "#d93025" },
});
