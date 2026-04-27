import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, Card, CardContent } from "@rakoi/web-ui";
import { Copy, Check, MessageCircle } from "lucide-react";
import { captureException, track } from "@/lib/analytics";

type Props = {
  inviteCode: string | null;
  groupName: string;
};

export function InviteCard({ inviteCode, groupName }: Props) {
  const [copied, setCopied] = useState(false);

  const inviteUrl = useMemo(() => {
    if (!inviteCode) return null;
    if (typeof window === "undefined") return `/join/${inviteCode}`;
    return `${window.location.origin}/join/${inviteCode}`;
  }, [inviteCode]);

  if (!inviteCode || !inviteUrl) return null;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Te invito a *${groupName}* en Rakoi.\n\nÚnete: ${inviteUrl}`,
  )}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success("Link copiado");
      track("invite_link_copied");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      captureException(err, { source: "invite_card_copy" });
      toast.error("No se pudo copiar el link");
    }
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-fg-muted font-semibold">
            Invita al grupo
          </p>
          <code className="block mt-1.5 text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary font-mono">
            {inviteUrl}
          </code>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleCopy} className="flex-1">
            {copied ? <Check className="text-positive" /> : <Copy className="size-3.5" />}
            {copied ? "Copiado" : "Copiar"}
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
              WhatsApp
            </Button>
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
