import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, Trash2 } from "lucide-react-native";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Cta, TextButton } from "@/components/marea/buttons";
import { Field, FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { Icon } from "@/components/marea/icon";
import { Row } from "@/components/marea/row";
import { goBack, PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { ConfirmSheet } from "@/components/marea/sheet";
import { PendingScreen } from "@/components/marea/states";
import { Caption, Txt } from "@/components/marea/text";
import { useMarea } from "@/components/marea/theme";
import { useDeleteGroup, useGroupDetail, useUpdateGroup } from "@/features/expenses/hooks";
import type { GroupDetailResult } from "@/features/expenses/types";
import { isGroupAdmin } from "@/features/groups/permissions";
import { deleteGroupBody, groupUpdate, peopleCaption } from "@/features/groups/settings";
import { errorMessage } from "@/lib/error-message";
import { resetSettled, startOnce } from "@/lib/mutations";

export default function GroupSettingsScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { t } = useI18n();
  const detail = useGroupDetail(groupId);

  if (!detail.data) {
    return (
      <PendingScreen
        header={<StackHeader />}
        error={detail.isError ? errorMessage(detail.error, t.groupSettings.loadError, t) : null}
        onRetry={detail.refetch}
      />
    );
  }
  return <Settings groupId={groupId} detail={detail.data} onRefresh={detail.refetch} />;
}

/** Admins rename and delete the group; the API rejects both from anyone else. */
function Settings({
  groupId,
  detail: { group, members, currentMemberId },
  onRefresh,
}: {
  groupId: string;
  detail: GroupDetailResult;
  onRefresh: () => Promise<unknown>;
}) {
  const { colors } = useMarea();
  const { t } = useI18n();
  const admin = isGroupAdmin(members, currentMemberId);
  // Null until typed in, so a refetch updates the field but never what was typed.
  const [typedName, setTypedName] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const update = useUpdateGroup(groupId);
  const remove = useDeleteGroup(groupId, () => {
    setConfirming(false);
    // Lands on the Grupos tab, whichever screen the group was opened from.
    router.dismissTo("/(tabs)/groups");
  });
  const name = typedName ?? group.name;
  const saving = useRef(false);
  const deleting = useRef(false);

  function handleSave() {
    if (update.isPending) return;
    resetSettled(update);
    if (!name.trim()) return setNameError(t.newGroup.nameError);
    setNameError(null);
    const body = groupUpdate(group, name);
    if (!body) return goBack();
    startOnce(saving, (done) => update.mutate(body, { onSuccess: goBack, onSettled: done }));
  }

  function askToDelete() {
    remove.reset();
    setConfirming(true);
  }

  const links = [
    {
      screen: "members",
      title: t.groupSettings.people,
      caption: peopleCaption(members, t),
    },
    {
      screen: "invite",
      title: t.group.invite,
      caption: group.inviteCode ? t.groupSettings.inviteCode(group.inviteCode) : null,
    },
    {
      screen: "summary",
      title: t.group.shareSummary,
      caption: t.groupSettings.summaryCaption,
    },
  ] as const;

  return (
    <>
      <Screen
        header={<StackHeader />}
        footer={
          admin ? (
            <>
              <FormError>
                {nameError ??
                  (update.isError
                    ? errorMessage(update.error, t.groupSettings.saveError, t)
                    : null)}
              </FormError>
              <Cta
                quiet
                label={t.groupSettings.save}
                loading={update.isPending}
                onPress={handleSave}
              />
            </>
          ) : null
        }
        onRefresh={onRefresh}
      >
        <PageTitle gap={20}>{t.groupSettings.title}</PageTitle>
        {admin ? (
          <Field
            label={t.groupSettings.name}
            size={20}
            maxLength={100}
            value={name}
            onChangeText={(value) => {
              setTypedName(value);
              setNameError(null);
              resetSettled(update);
            }}
          />
        ) : (
          <View>
            <Caption>{t.groupSettings.name}</Caption>
            <Txt size={20} weight={500} style={styles.name}>
              {group.name}
            </Txt>
          </View>
        )}
        <View style={styles.links}>
          {links.map((link, i) => (
            <Row
              key={link.screen}
              title={link.title}
              caption={link.caption}
              right={<Icon icon={ChevronRight} color={colors.text2} />}
              last={i === links.length - 1 && !admin}
              onPress={() => router.push(`/group/${groupId}/${link.screen}`)}
            />
          ))}
        </View>
        {admin ? (
          <TextButton
            icon={Trash2}
            label={t.groupSettings.delete}
            style={styles.delete}
            disabled={update.isPending}
            onPress={askToDelete}
          />
        ) : null}
      </Screen>

      {confirming ? (
        <ConfirmSheet
          title={t.groupSettings.deleteTitle(group.name)}
          body={deleteGroupBody(group, t)}
          confirm={t.groupSettings.deleteConfirm}
          cancel={t.groupSettings.deleteBack}
          loading={remove.isPending}
          error={remove.isError ? errorMessage(remove.error, t.groupSettings.deleteError, t) : null}
          onConfirm={() =>
            startOnce(deleting, (done) => remove.mutate(undefined, { onSettled: done }))
          }
          // While the request is out there is no going back from it.
          onClose={() => {
            if (!remove.isPending) setConfirming(false);
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  name: { minHeight: 44, paddingTop: 8 },
  links: { paddingTop: 12 },
  delete: { marginTop: 12 },
});
