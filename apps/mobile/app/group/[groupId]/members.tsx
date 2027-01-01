import { router, useLocalSearchParams } from "expo-router";
import { UserPlus, X } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { Cta, IconButton, SmallButton } from "@/components/marea/buttons";
import { useI18n } from "@/components/marea/i18n";
import { Field, FormError } from "@/components/marea/field";
import { Row } from "@/components/marea/row";
import { PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { ConfirmSheet } from "@/components/marea/sheet";
import { PendingScreen } from "@/components/marea/states";
import type { Catalog } from "@/i18n";
import { useAddOfflineMember, useGroupDetail, useRemoveMember } from "@/features/expenses/hooks";
import type { GroupMember } from "@/features/expenses/types";
import { canRemoveMember, removeMemberFailure } from "@/features/groups/permissions";
import { errorMessage } from "@/lib/error-message";
import { initials } from "@/lib/names";

function memberCaption(member: GroupMember, currentMemberId: string, t: Catalog): string | null {
  if (member.id === currentMemberId) return t.common.you;
  return member.isOffline ? t.members.offline : member.email;
}

export default function GroupMembersScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { t } = useI18n();
  const detail = useGroupDetail(groupId);
  const addMember = useAddOfflineMember(groupId);
  const removeMember = useRemoveMember(groupId);
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState<GroupMember | null>(null);

  if (!detail.data) {
    return (
      <PendingScreen
        header={<StackHeader />}
        error={detail.isError ? errorMessage(detail.error, t.members.loadError, t) : null}
        onRetry={detail.refetch}
      />
    );
  }
  const { members, currentMemberId } = detail.data;

  function handleAdd() {
    const trimmed = name.trim();
    if (!trimmed || addMember.isPending) return;
    addMember.mutate(trimmed, { onSuccess: () => setName("") });
  }

  function askToRemove(member: GroupMember) {
    removeMember.reset();
    setRemoving(member);
  }

  return (
    <>
      <Screen
        header={<StackHeader />}
        footer={
          <Cta
            icon={UserPlus}
            label={t.members.inviteWithLink}
            onPress={() => router.push(`/group/${groupId}/invite`)}
          />
        }
        onRefresh={detail.refetch}
      >
        <PageTitle gap={20}>{t.group.members}</PageTitle>
        <View style={styles.add}>
          <View style={styles.name}>
            <Field
              label={t.members.addByName}
              placeholder={t.members.namePlaceholder}
              value={name}
              onChangeText={setName}
              returnKeyType="done"
              onSubmitEditing={handleAdd}
            />
          </View>
          <SmallButton
            label={t.members.add}
            disabled={!name.trim()}
            loading={addMember.isPending}
            onPress={handleAdd}
          />
        </View>
        {addMember.isError ? (
          <FormError>{errorMessage(addMember.error, t.members.addError, t)}</FormError>
        ) : null}
        {members.map((member, i) => (
          <Row
            key={member.id}
            left={<Avatar letters={initials(member.displayName)} />}
            title={member.displayName}
            caption={memberCaption(member, currentMemberId, t)}
            right={
              canRemoveMember(members, currentMemberId, member) ? (
                <IconButton
                  icon={X}
                  label={t.members.removeLabel(member.displayName)}
                  onPress={() => askToRemove(member)}
                />
              ) : null
            }
            last={i === members.length - 1}
          />
        ))}
      </Screen>

      {removing ? (
        <ConfirmSheet
          title={t.members.removeTitle(removing.displayName)}
          body={t.members.removeBody}
          confirm={t.members.removeConfirm}
          loading={removeMember.isPending}
          error={
            removeMember.isError
              ? errorMessage(
                  removeMember.error,
                  removeMemberFailure(members, currentMemberId, t),
                  t,
                )
              : null
          }
          onConfirm={() => removeMember.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
          onClose={() => setRemoving(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  add: { flexDirection: "row", alignItems: "flex-end", gap: 12, paddingBottom: 12 },
  name: { flex: 1 },
});
