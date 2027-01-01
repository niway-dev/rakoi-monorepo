import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams } from "expo-router";
import { Check, Copy, RefreshCw, Share2 } from "lucide-react-native";
import { useState } from "react";
import { Share, StyleSheet } from "react-native";

import { Cta, TextButton } from "@/components/marea/buttons";
import { useI18n } from "@/components/marea/i18n";
import { CardFact, CardLink, NumberCard, useIsNarrowPhone } from "@/components/marea/number-card";
import { PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { ConfirmSheet } from "@/components/marea/sheet";
import { PendingScreen } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Caption, Txt } from "@/components/marea/text";
import { useGroupDetail } from "@/features/expenses/hooks";
import { isGroupAdmin } from "@/features/groups/permissions";
import { useRegenerateInvite } from "@/features/invites/hooks";
import { buildInviteMessage, inviteLimits } from "@/features/invites/invite-code";
import { errorMessage } from "@/lib/error-message";

export default function GroupInviteScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const narrowPhone = useIsNarrowPhone();
  const detail = useGroupDetail(groupId);
  const regenerate = useRegenerateInvite(groupId);
  const [copied, setCopied] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!detail.data) {
    return (
      <PendingScreen
        header={<StackHeader />}
        error={detail.isError ? errorMessage(detail.error, t.invite.loadError, t) : null}
        onRetry={detail.refetch}
      />
    );
  }

  const { group, members, currentMemberId } = detail.data;
  const code = group.inviteCode;
  const limits = inviteLimits(group, locale, t);
  const isCopied = code !== null && copied === code;

  async function handleCopy() {
    if (!code) return;
    await Clipboard.setStringAsync(code);
    setCopied(code);
  }

  function handleShare() {
    if (!code) return;
    // Rejects when the person closes the share panel; there is nothing to fix.
    Share.share({ message: buildInviteMessage(group.name, code, t) }).catch(() => {});
  }

  return (
    <>
      <Screen
        header={<StackHeader />}
        footer={
          <Cta quiet icon={Share2} label={t.invite.share} disabled={!code} onPress={handleShare} />
        }
      >
        <PageTitle subtitle={group.name}>{t.invite.title}</PageTitle>
        <NumberCard
          wide
          label={t.invite.code}
          footer={
            <>
              <CardFact>{t.invite.writtenInGroups}</CardFact>
              <CardLink
                label={isCopied ? t.invite.copied : t.invite.copy}
                icon={isCopied ? Check : Copy}
                disabled={!code}
                onPress={handleCopy}
              />
            </>
          }
        >
          <Txt
            size={narrowPhone ? 36 : 46}
            weight={700}
            leading={1}
            tracking={0.01}
            color={colors.ink}
            maxFontSizeMultiplier={1}
            selectable
            style={styles.code}
          >
            {code ?? "—"}
          </Txt>
        </NumberCard>
        <Txt color={colors.text2} style={styles.help}>
          {t.invite.help}
        </Txt>
        {limits ? <Caption>{limits}</Caption> : null}
        {isGroupAdmin(members, currentMemberId) ? (
          <TextButton
            icon={RefreshCw}
            label={t.invite.regenerate}
            onPress={() => {
              regenerate.reset();
              setConfirming(true);
            }}
          />
        ) : null}
      </Screen>

      {confirming ? (
        <ConfirmSheet
          title={t.invite.regenerateTitle}
          body={t.invite.regenerateBody}
          confirm={t.invite.regenerate}
          loading={regenerate.isPending}
          error={
            regenerate.isError ? errorMessage(regenerate.error, t.invite.regenerateError, t) : null
          }
          onConfirm={() => regenerate.mutate(undefined, { onSuccess: () => setConfirming(false) })}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  code: { paddingTop: 6 },
  help: { paddingTop: 24, paddingBottom: 8 },
});
