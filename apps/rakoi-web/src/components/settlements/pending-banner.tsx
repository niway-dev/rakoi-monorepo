// apps/rakoi-web/src/components/settlements/pending-banner.tsx
import { useState } from "react";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  DialogDescription,
  Label,
  Textarea,
} from "@rakoi/web-ui";
import { Check, X } from "lucide-react";
import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import type { PaymentRow, SettlementRow } from "@rakoi/api-contract";
import { api } from "@/lib/api-client";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { track, captureException } from "@/lib/analytics";
import { useTranslations } from "@rakoi/i18n";

type PendingItem = PaymentRow & { settlement: SettlementRow };

export function PendingBanner({
  pending,
  groupId,
  currencyCode,
  currentMemberId,
}: {
  pending: PendingItem[];
  groupId: string;
  currencyCode: string;
  currentMemberId: string | undefined;
}) {
  if (pending.length === 0) return null;
  return (
    <div className="space-y-2.5 mb-4">
      {pending.map((p) => (
        <PendingRow
          key={p.id}
          payment={p}
          groupId={groupId}
          currencyCode={currencyCode}
          currentMemberId={currentMemberId}
        />
      ))}
    </div>
  );
}

function PendingRow({
  payment,
  groupId,
  currencyCode,
  currentMemberId,
}: {
  payment: PendingItem;
  groupId: string;
  currencyCode: string;
  currentMemberId: string | undefined;
}) {
  const t = useTranslations("settlements");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reason, setReason] = useState("");

  const paymentMethodLabels: Record<string, string> = {
    [PAYMENT_METHODS.YAPE]: t("paymentMethods.yape"),
    [PAYMENT_METHODS.PLIN]: t("paymentMethods.plin"),
    [PAYMENT_METHODS.CASH]: t("paymentMethods.cash"),
    [PAYMENT_METHODS.TRANSFER]: t("paymentMethods.transfer"),
    [PAYMENT_METHODS.OTHER]: t("paymentMethods.other"),
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["group-balances"] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const r = await api.payments.confirmPayment({ paymentId: payment.id });
      if (r.error) throw new Error(r.error.message);
      return r.data;
    },
    onSuccess: () => {
      track("payment_confirmed");
      invalidateAll();
      toast.success(t("pendingBanner.paymentConfirmed"));
    },
    onError: (err: Error) => {
      captureException(err, { source: "confirm_payment", groupId });
      toast.error(err.message || t("pendingBanner.confirmFailed"));
    },
  });

  const disputeMutation = useMutation({
    mutationFn: async () => {
      const r = await api.payments.disputePayment({
        paymentId: payment.id,
        reason: reason || undefined,
      });
      if (r.error) throw new Error(r.error.message);
      return r.data;
    },
    onSuccess: () => {
      track("payment_disputed");
      invalidateAll();
      toast.success(t("pendingBanner.paymentDisputed"));
      setDisputeOpen(false);
      setReason("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "dispute_payment", groupId });
      toast.error(err.message || t("pendingBanner.disputeFailed"));
    },
  });

  const submitterName =
    payment.submittedBy === currentMemberId ? tCommon("you") : payment.submitterName;

  return (
    <Card className="border-gold-400/30">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-fg">
              {t("pendingBanner.saysPaid", { name: submitterName })}{" "}
              <span className="font-display font-bold text-accent">
                {formatAmount(payment.amount, currencyCode)}
              </span>
            </p>
            <p className="text-xs text-fg-muted">
              {t("pendingBanner.via")} {paymentMethodLabels[payment.method] ?? payment.method}
              {payment.note && ` — "${payment.note}"`}
            </p>
            <p className="text-xs text-fg-muted">
              {new Date(payment.createdAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="positive"
              size="sm"
              onClick={() => confirmMutation.mutate()}
              disabled={confirmMutation.isPending}
            >
              <Check className="size-3.5" />
              {t("pendingBanner.confirm")}
            </Button>
            <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
              <DialogTrigger render={<Button variant="outline" size="sm" />}>
                <X className="size-3.5" />
                {t("pendingBanner.dispute")}
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("pendingBanner.disputeTitle")}</DialogTitle>
                  <DialogDescription>
                    {t("pendingBanner.disputeDesc", {
                      name: submitterName,
                      amount: formatAmount(payment.amount, currencyCode),
                    })}
                  </DialogDescription>
                </DialogHeader>
                <div>
                  <Label htmlFor="dispute-reason">{t("pendingBanner.reasonLabel")}</Label>
                  <Textarea
                    id="dispute-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t("pendingBanner.reasonPlaceholder")}
                    rows={2}
                  />
                </div>
                <DialogFooter>
                  <DialogClose render={<Button variant="outline" />}>
                    {t("pendingBanner.cancel")}
                  </DialogClose>
                  <Button
                    variant="destructive"
                    onClick={() => disputeMutation.mutate()}
                    disabled={disputeMutation.isPending}
                  >
                    {disputeMutation.isPending
                      ? tCommon("loading")
                      : t("pendingBanner.disputeButton")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
