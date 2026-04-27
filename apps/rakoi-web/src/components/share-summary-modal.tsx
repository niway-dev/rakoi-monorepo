import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from "@rakoi/web-ui";
import { Copy, Check, MessageCircle, RefreshCw, Loader2 } from "lucide-react";
import { generateShareSummary, getGroupShareLink } from "@/server-functions/share-summary";
import { captureException, track } from "@/lib/analytics";

type Props = {
  groupId: string;
  groupName: string;
  isAdmin: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ShareSummaryModal({ groupId, groupName, isAdmin, open, onOpenChange }: Props) {
  const [copied, setCopied] = useState(false);
  const queryClient = useQueryClient();

  const linkQuery = useQuery({
    queryKey: ["group-share-link", groupId],
    queryFn: () => getGroupShareLink({ data: { groupId } }),
    enabled: open,
  });
  const slug = linkQuery.data?.data?.slug ?? null;
  const shareUrl =
    slug && typeof window !== "undefined" ? `${window.location.origin}/s/${slug}` : null;

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await generateShareSummary({ data: { groupId } });
      if (res.error) throw new Error(res.error.message);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group-share-link", groupId] });
    },
    onError: (err) => {
      captureException(err, { source: "share_summary_modal_generate" });
      toast.error("No se pudo generar el link");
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
      toast.success("Link copiado");
      track("share_summary_copied");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      captureException(err, { source: "share_summary_modal_copy" });
      toast.error("No se pudo copiar");
    }
  };

  const whatsappHref = shareUrl
    ? `https://wa.me/?text=${encodeURIComponent(
        `Mira los gastos de *${groupName}* en Rakoi (sin cuenta): ${shareUrl}`,
      )}`
    : "#";

  const handleRegenerate = () => {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Esto invalidará el link anterior. ¿Continuar?")
    )
      return;
    generateMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Compartir resumen del grupo</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="text-xs text-fg-secondary">
            Cualquiera con este link puede ver los gastos del grupo en modo solo lectura. No
            requiere cuenta.
          </p>

          {linkQuery.isLoading || generateMutation.isPending ? (
            <p className="flex items-center gap-2 text-xs text-fg-muted">
              <Loader2 className="animate-spin size-3.5" /> Generando link…
            </p>
          ) : shareUrl ? (
            <code className="block text-xs bg-surface-raised border border-border px-3 py-2 rounded-lg truncate text-fg-secondary font-mono">
              {shareUrl}
            </code>
          ) : null}

          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleCopy} disabled={!shareUrl}>
              {copied ? <Check className="text-positive" /> : <Copy className="size-3.5" />}
              Copiar link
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
                Compartir WhatsApp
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
                Regenerar link
              </Button>
              <p className="text-[11px] text-fg-muted">Esto invalida el link anterior.</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
