import { router, useLocalSearchParams } from "expo-router";
import { Check, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { Cta, IconButton } from "@/components/marea/buttons";
import { FormError } from "@/components/marea/field";
import { HeroScreen } from "@/components/marea/hero-screen";
import { Icon } from "@/components/marea/icon";
import { SectionHeading, StackHeader, goBack } from "@/components/marea/screen";
import { PendingScreen } from "@/components/marea/states";
import { useI18n } from "@/components/marea/i18n";
import { useMarea } from "@/components/marea/theme";
import { Caption, Title, Txt } from "@/components/marea/text";
import { groupIntro } from "@/features/invites/group-intro";
import { useInvitePreview, useJoinGroup } from "@/features/invites/hooks";
import { extractInviteCode } from "@/features/invites/invite-code";
import { errorMessage } from "@/lib/error-message";
import { initials } from "@/lib/names";

/**
 * Invitation to a group. Reached from "¿Tienes un código?" or a deep link
 * (`mobile://join/CODE`). Optionally claims a member without an account, so
 * their past expenses carry over to the person joining.
 */
export default function InvitationScreen() {
  const { colors } = useMarea();
  const { t } = useI18n();
  const params = useLocalSearchParams<{ code: string }>();
  const code = extractInviteCode(params.code ?? "");
  const preview = useInvitePreview(code);
  const join = useJoinGroup();
  const [claimId, setClaimId] = useState<string>();

  if (!code || !preview.data) {
    let error: string | null = null;
    if (!code) error = "El enlace de invitación no es válido.";
    else if (preview.isError) {
      error = errorMessage(preview.error, "No pudimos abrir la invitación.", t, {
        "Not found": "Ese código no existe o ya venció.",
      });
    }
    return (
      <PendingScreen
        header={<StackHeader close />}
        error={error}
        onRetry={code ? preview.refetch : undefined}
      />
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
    <HeroScreen
      wavesHeight={380}
      header={
        <View style={styles.close}>
          <IconButton icon={X} label="Cerrar" onPress={goBack} />
        </View>
      }
      hero={
        <>
          <Txt weight={500} color={colors.text2}>
            Te invitaron a
          </Txt>
          <Title size={44} style={styles.name}>
            {group.name}
          </Title>
          <Txt style={styles.intro}>{groupIntro(group)}</Txt>
        </>
      }
    >
      {!alreadyMember && offlineMembers.length > 0 ? (
        <View style={styles.claim} accessibilityRole="radiogroup">
          <SectionHeading top={0}>¿Ya te habían agregado?</SectionHeading>
          <Caption style={styles.hint}>
            Elige tu nombre y conservas tus gastos. Es opcional.
          </Caption>
          {offlineMembers.map((member, i) => {
            const selected = member.id === claimId;
            const last = i === offlineMembers.length - 1;
            return (
              <Pressable
                key={member.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`Soy ${member.displayName}`}
                onPress={() => setClaimId(selected ? undefined : member.id)}
                style={[
                  styles.member,
                  !last && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                ]}
              >
                <Avatar letters={initials(member.displayName)} />
                <Txt weight={selected ? 600 : 500} numberOfLines={1} style={styles.memberName}>
                  {member.displayName}
                </Txt>
                {selected ? <Icon icon={Check} color={colors.accentText} /> : null}
                <Caption
                  weight={selected ? 600 : 400}
                  color={selected ? colors.accentText : colors.text2}
                >
                  Soy yo
                </Caption>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {join.isError ? (
        <FormError>
          {errorMessage(join.error, "No pudimos unirte al grupo. Inténtalo otra vez.", t)}
        </FormError>
      ) : null}
      {alreadyMember ? (
        <Cta label="Abrir grupo" onPress={() => router.replace(`/group/${group.id}`)} />
      ) : (
        <Cta label="Unirme al grupo" loading={join.isPending} onPress={handleJoin} />
      )}
    </HeroScreen>
  );
}

const styles = StyleSheet.create({
  close: { height: 44, paddingHorizontal: 12 },
  name: { paddingTop: 4, paddingBottom: 8 },
  intro: { maxWidth: 320, paddingBottom: 12 },
  claim: { paddingBottom: 20 },
  hint: { paddingBottom: 4 },
  member: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68 },
  memberName: { flex: 1 },
});
