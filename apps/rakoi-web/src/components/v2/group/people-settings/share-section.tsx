import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import type { GroupDetail } from "@rakoi/api-contract";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { Button, toast } from "@rakoi/web-ui/v2";
import { captureException, track } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { copyText } from "./copy-text";
import { InviteSettings } from "./invite-settings";
import { sheetStyles } from "./styles";

const linkKey = (groupId: string) => ["group-share-link", groupId] as const;

const inviteUrl = (code: string) => `${window.location.origin}/join/${code}`;
const summaryUrl = (slug: string) => `${window.location.origin}/s/${slug}`;

export function ShareSection({ group, isAdmin }: { group: GroupDetail; isAdmin: boolean }) {
  const t = useTranslations("peopleSettings");

  return (
    <section {...stylex.props(sheetStyles.section)} aria-labelledby="share-heading">
      <h2 id="share-heading" {...stylex.props(text.title, sheetStyles.heading)}>
        {t("share")}
      </h2>
      {group.inviteCode && <InvitationRow group={group} code={group.inviteCode} />}
      <SummaryRow group={group} isAdmin={isAdmin} />
      {isAdmin && <InviteSettings group={group} />}
    </section>
  );
}

function WhatsAppLink({
  label,
  message,
  onClick,
}: {
  label: string;
  message: string;
  onClick?: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      nativeButton={false}
      style={sheetStyles.iconButton}
      render={
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          onClick={onClick}
        />
      }
    >
      <MessageCircle size={20} aria-hidden="true" />
    </Button>
  );
}

function InvitationRow({ group, code }: { group: GroupDetail; code: string }) {
  const t = useTranslations("peopleSettings");

  const copy = async () => {
    try {
      await copyText(inviteUrl(code));
      toast.success(t("linkCopied"));
      track("invite_link_copied");
    } catch (error) {
      captureException(error, { source: "invite_card_copy" });
      toast.error(t("copyFailed"));
    }
  };

  return (
    <div {...stylex.props(sheetStyles.row, sheetStyles.shareRow)}>
      <div {...stylex.props(sheetStyles.text)}>
        <span {...stylex.props(sheetStyles.name)}>{t("invitation")}</span>
        <span {...stylex.props(sheetStyles.secondary)}>{t("code", { code })}</span>
      </div>
      <WhatsAppLink
        label={t("whatsappInvite")}
        message={t("inviteMessage", { groupName: group.name, link: inviteUrl(code) })}
        onClick={() => track("invite_link_whatsapp_opened")}
      />
      <Button
        variant="default"
        style={sheetStyles.button}
        aria-label={t("copyInvite")}
        onClick={() => void copy()}
      >
        {t("copyLink")}
      </Button>
    </div>
  );
}

function SummaryRow({ group, isAdmin }: { group: GroupDetail; isAdmin: boolean }) {
  const t = useTranslations("peopleSettings");
  const queryClient = useQueryClient();
  const [copying, setCopying] = useState(false);

  const link = useQuery({
    queryKey: linkKey(group.id),
    queryFn: () => api.sharing.getGroupShareLink({ groupId: group.id }),
  });
  const slug = link.data?.data?.slug ?? null;

  // Creates the public page, or brings the existing one up to date: the server
  // keeps the same address and stores what the group looks like now.
  const generate = useMutation({
    mutationFn: async () => {
      const result = await api.sharing.generateShareSummary({ groupId: group.id });
      if (result.error || !result.data) throw new Error(result.error?.message ?? "No link");
      return result.data.slug;
    },
    onSuccess: (next) => {
      queryClient.setQueryData(linkKey(group.id), { data: { slug: next }, error: null });
    },
    onError: (error) => {
      captureException(error, { source: "share_summary_modal_generate" });
      toast.error(t("linkFailed"));
    },
  });

  const copy = async () => {
    setCopying(true);
    const url = slug ? summaryUrl(slug) : generate.mutateAsync().then(summaryUrl);
    try {
      await copyText(url);
      track("share_summary_copied");
      toast.success(t("linkCopied"));
    } catch (error) {
      // A link that could not be created was reported already.
      const created = await Promise.resolve(url).then(
        () => true,
        () => false,
      );
      if (!created) return;
      captureException(error, { source: "share_summary_modal_copy" });
      toast.error(t("copyFailed"));
    } finally {
      setCopying(false);
    }
  };

  return (
    <>
      <div {...stylex.props(sheetStyles.row, sheetStyles.shareRow)}>
        <div {...stylex.props(sheetStyles.text)}>
          <span {...stylex.props(sheetStyles.name)}>{t("summary")}</span>
          <span {...stylex.props(sheetStyles.secondary)}>{t("summaryHint")}</span>
        </div>
        {slug && (
          <WhatsAppLink
            label={t("whatsappSummary")}
            message={t("summaryMessage", { groupName: group.name, link: summaryUrl(slug) })}
          />
        )}
        <Button
          variant="default"
          style={sheetStyles.button}
          aria-label={t("copySummary")}
          disabled={link.isPending || copying}
          onClick={() => void copy()}
        >
          {t("copyLink")}
        </Button>
      </div>
      {isAdmin && slug && (
        <Button
          variant="ghost"
          style={sheetStyles.textButton}
          disabled={generate.isPending}
          onClick={() =>
            generate.mutate(undefined, {
              onSuccess: () => toast.success(t("summaryUpdated")),
            })
          }
        >
          {t("updateSummary")}
        </Button>
      )}
    </>
  );
}
