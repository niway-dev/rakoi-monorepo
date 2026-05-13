import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "@rakoi/i18n";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from "@rakoi/web-ui";
import { Copy, Check, MessageCircle, RefreshCw, Loader2 } from "lucide-react";
import { api } from "@/lib/api-client";
import { captureException, track } from "@/lib/analytics";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Props = {
  groupId: string;
  groupName: string;
  isAdmin: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ShareSummaryModal({ groupId, groupName, isAdmin, open, onOpenChange }: Props) {
  const t = useTranslations("members");
  const [copied, setCopied] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const queryClient = useQueryClient();

  const linkQuery = useQuery({
    queryKey: ["group-share-link", groupId],
    queryFn: () => api.sharing.getGroupShareLink({ groupId }),
    enabled: open,
  });
  const slug = linkQuery.data?.data?.slug ?? null;
  const shareUrl =
    slug && typeof window !== "undefined" ? `${window.location.origin}/s/${slug}` : null;

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await api.sharing.generateShareSummary({ groupId });
      if (res.error) throw new Error(res.error.message);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-share-link", groupId] });
    },
    onError: (err) => {
      captureException(err, { source: "share_summary_modal_generate" });
      toast.error(t("shareSummary.generateFailed"));
    },
  });

  // Lazy-generate when modal opens and no slug exists
  useEffect(() => {
    if (
      open &&
      linkQuery.isSuccess &&
      !slug &&
      !generateMutation.isPending &&
      !generateMutation.isSuccess
    ) {
      generateMutation.mutate();
    }
  }, [open, linkQuery.isSuccess, slug, generateMutation]);

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success(t("shareSummary.linkCopied"));
      track("share_summary_copied");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      captureException(err, { source: "share_summary_modal_copy" });
      toast.error(t("shareSummary.copyFailed"));
    }
  };

  const whatsappHref = shareUrl
    ? `https://wa.me/?text=${encodeURIComponent(
        `View expenses for *${groupName}* on Rakoi (no account needed): ${shareUrl}`,
      )}`
    : "#";

  const handleRegenerate = () => setConfirmRegenerate(true);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("shareSummary.title")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-xs text-fg-secondary">{t("shareSummary.desc")}</p>

            {linkQuery.isLoading || generateMutation.isPending ? (
              <p className="flex items-center gap-2 text-xs text-fg-muted">
                <Loader2 className="animate-spin size-3.5" /> {t("shareSummary.generating")}
              </p>
            ) : shareUrl ? (
              <div className="overflow-hidden">
                <code className="block text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary font-mono">
                  {shareUrl}
                </code>
              </div>
            ) : null}

            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={handleCopy} disabled={!shareUrl}>
                {copied ? <Check className="text-positive" /> : <Copy className="size-3.5" />}
                {t("shareSummary.copyLink")}
              </Button>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className={shareUrl ? "" : "pointer-events-none opacity-50"}
              >
                <Button variant="outline" size="sm" type="button">
                  <MessageCircle className="size-3.5" />
                  {t("shareSummary.shareWhatsapp")}
                </Button>
              </a>
            </div>

            {isAdmin && shareUrl && (
              <div className="border-t border-border pt-3 space-y-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRegenerate}
                  disabled={generateMutation.isPending}
                >
                  {generateMutation.isPending ? (
                    <Loader2 className="animate-spin size-3.5" />
                  ) : (
                    <RefreshCw className="size-3.5" />
                  )}
                  {t("shareSummary.regenerate")}
                </Button>
                <p className="text-[11px] text-fg-muted">{t("shareSummary.regenerateNote")}</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmRegenerate}
        onClose={() => setConfirmRegenerate(false)}
        onConfirm={() => {
          setConfirmRegenerate(false);
          generateMutation.mutate();
        }}
        isLoading={generateMutation.isPending}
        title={t("shareSummary.regenerateTitle")}
        description={t("shareSummary.regenerateDesc")}
        confirmLabel={t("shareSummary.regenerate")}
        variant="default"
      />
    </>
  );
}
