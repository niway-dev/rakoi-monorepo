import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "@rakoi/i18n";
import { Button, Card, CardContent } from "@rakoi/web-ui";
import { Copy, Check, MessageCircle } from "lucide-react";
import { captureException, track } from "@/lib/analytics";

type Props = {
  inviteCode: string | null;
  groupName: string;
};

export function InviteCard({ inviteCode, groupName }: Props) {
  const t = useTranslations("members");
  const [copied, setCopied] = useState(false);
  const [inviteUrl, setInviteUrl] = useState(inviteCode ? `/join/${inviteCode}` : null);

  useEffect(() => {
    if (inviteCode) setInviteUrl(`${window.location.origin}/join/${inviteCode}`);
  }, [inviteCode]);

  if (!inviteCode || !inviteUrl) return null;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Te invito a *${groupName}* en Rakoi.\n\nÚnete: ${inviteUrl}`,
  )}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success(t("inviteCard.linkCopied"));
      track("invite_link_copied");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      captureException(err, { source: "invite_card_copy" });
      toast.error(t("inviteCard.copyFailed"));
    }
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-fg-muted font-semibold">
            {t("inviteCard.title")}
          </p>
          <code className="block mt-1.5 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary font-mono">
            {inviteUrl}
          </code>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleCopy} className="flex-1">
            {copied ? <Check className="text-positive" /> : <Copy className="size-3.5" />}
            {copied ? t("inviteCard.copied") : t("inviteCard.copy")}
          </Button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("invite_link_whatsapp_opened")}
            aria-label="WhatsApp"
            className="flex-1"
          >
            <Button variant="outline" size="sm" className="w-full" type="button">
              <MessageCircle className="size-3.5" />
              {t("inviteCard.whatsapp")}
            </Button>
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
