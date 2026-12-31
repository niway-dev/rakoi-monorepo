import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams } from "expo-router";
import { Check, Copy, RefreshCw, Share2 } from "lucide-react-native";
import { useState } from "react";
import { Share, StyleSheet } from "react-native";

import { Cta, TextButton } from "@/components/marea/buttons";
import { CardFact, CardLink, NumberCard } from "@/components/marea/number-card";
import { PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { ConfirmSheet } from "@/components/marea/sheet";
import { PendingScreen } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Caption, Txt } from "@/components/marea/text";
import { useGroupDetail } from "@/features/expenses/hooks";
import type { GroupDetail } from "@/features/expenses/types";
import { useRegenerateInvite } from "@/features/invites/hooks";
import { buildInviteMessage } from "@/features/invites/invite-code";
import { formatDay } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";

/** Limits the group set on its code, when it has any. */
function inviteLimits({ inviteMaxUses, inviteUseCount, inviteExpiresAt }: GroupDetail): string {
  return [
    inviteMaxUses === null ? null : `Usado ${inviteUseCount} de ${inviteMaxUses} veces`,
    inviteExpiresAt ? `Vence el ${formatDay(inviteExpiresAt)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export default function GroupInviteScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { colors } = useMarea();
  const detail = useGroupDetail(groupId);
  const regenerate = useRegenerateInvite(groupId);
  const [copied, setCopied] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!detail.data) {
    return (
      <PendingScreen
        header={<StackHeader />}
        error={detail.isError ? errorMessage(detail.error, "No pudimos traer el código.") : null}
        onRetry={detail.refetch}
      />
    );
  }

  const { group } = detail.data;
  const code = group.inviteCode;
  const limits = inviteLimits(group);
  const isCopied = code !== null && copied === code;

  async function handleCopy() {
    if (!code) return;
    await Clipboard.setStringAsync(code);
    setCopied(code);
  }

  function handleShare() {
    if (!code) return;
    // Rejects when the person closes the share panel; there is nothing to fix.
    Share.share({ message: buildInviteMessage(group.name, code) }).catch(() => {});
  }

  return (
    <>
      <Screen
        header={<StackHeader />}
        footer={
          <Cta
            quiet
            icon={Share2}
            label="Compartir invitación"
            disabled={!code}
            onPress={handleShare}
          />
        }
      >
        <PageTitle subtitle={group.name}>Invita a tu grupo</PageTitle>
        <NumberCard
          wide
          label="Código"
          footer={
            <>
              <CardFact>Se escribe en Grupos</CardFact>
              <CardLink
                label={isCopied ? "Copiado" : "Copiar"}
                icon={isCopied ? Check : Copy}
                disabled={!code}
                onPress={handleCopy}
              />
            </>
          }
        >
          <Txt
            size={46}
            weight={700}
            leading={1}
            tracking={0.01}
            color={colors.ink}
            numberOfLines={1}
            adjustsFontSizeToFit
            selectable
            style={styles.code}
          >
            {code ?? "—"}
          </Txt>
        </NumberCard>
        <Txt color={colors.text2} style={styles.help}>
          Tus amigos entran con el enlace o escribiendo este código.
        </Txt>
        {limits ? <Caption>{limits}</Caption> : null}
        <TextButton
          icon={RefreshCw}
          label="Generar otro código"
          onPress={() => {
            regenerate.reset();
            setConfirming(true);
          }}
        />
      </Screen>

      {confirming ? (
        <ConfirmSheet
          title="¿Generar otro código?"
          body="El código de ahora dejará de funcionar, también en las invitaciones que ya mandaste."
          confirm="Generar otro código"
          loading={regenerate.isPending}
          error={
            regenerate.isError
              ? errorMessage(regenerate.error, "No pudimos generar otro código.")
              : null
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
