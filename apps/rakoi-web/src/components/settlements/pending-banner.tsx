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
import type { PaymentRow, SettlementRow } from "@/server-functions/get-group-balances";
import { confirmPayment } from "@/server-functions/confirm-payment";
import { disputePayment } from "@/server-functions/dispute-payment";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { track, captureException } from "@/lib/analytics";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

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
  const queryClient = useQueryClient();
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reason, setReason] = useState("");

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["group-balances"] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const r = await confirmPayment({ data: { paymentId: payment.id } });
      if (r.error) throw new Error(r.error.message);
      return r.data;
    },
    onSuccess: () => {
      track("payment_confirmed");
      invalidateAll();
      toast.success("Payment confirmed");
    },
    onError: (err: Error) => {
      captureException(err, { source: "confirm_payment", groupId });
      toast.error(err.message || "Failed to confirm payment");
    },
  });

  const disputeMutation = useMutation({
    mutationFn: async () => {
      const r = await disputePayment({
        data: { paymentId: payment.id, reason: reason || undefined },
      });
      if (r.error) throw new Error(r.error.message);
      return r.data;
    },
    onSuccess: () => {
      track("payment_disputed");
      invalidateAll();
      toast.success("Payment disputed");
      setDisputeOpen(false);
      setReason("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "dispute_payment", groupId });
      toast.error(err.message || "Failed to dispute payment");
    },
  });

  const submitterName = payment.submittedBy === currentMemberId ? "You" : payment.submitterName;

  return (
    <Card className="border-gold-400/30">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-fg">
              {submitterName} says they paid{" "}
              <span className="font-display font-bold text-accent">
                {formatAmount(payment.amount, currencyCode)}
              </span>
            </p>
            <p className="text-xs text-fg-muted">
              via {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
              {payment.note && ` — "${payment.note}"`}
            </p>
            <p className="text-xs text-fg-muted">
              {new Date(payment.createdAt).toLocaleDateString("es-PE", {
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
              Confirm
            </Button>
            <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
              <DialogTrigger render={<Button variant="outline" size="sm" />}>
                <X className="size-3.5" />
                Dispute
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Dispute Payment</DialogTitle>
                  <DialogDescription>
                    {submitterName} says they paid {formatAmount(payment.amount, currencyCode)}. If
                    you didn't receive this, dispute it.
                  </DialogDescription>
                </DialogHeader>
                <div>
                  <Label htmlFor="dispute-reason">Reason (optional)</Label>
                  <Textarea
                    id="dispute-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., I didn't receive this transfer"
                    rows={2}
                  />
                </div>
                <DialogFooter>
                  <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
                  <Button
                    variant="destructive"
                    onClick={() => disputeMutation.mutate()}
                    disabled={disputeMutation.isPending}
                  >
                    {disputeMutation.isPending ? "..." : "Dispute Payment"}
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
