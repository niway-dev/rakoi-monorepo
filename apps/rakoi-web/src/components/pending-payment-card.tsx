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
import { CURRENCY_INFO, PAYMENT_METHODS } from "@rakoi/domain/constants";
import type { Currency, PaymentMethod } from "@rakoi/domain/constants";
import type { SettlementRow, PaymentRow } from "@/server-functions/get-group-balances";
import { confirmPayment } from "@/server-functions/confirm-payment";
import { disputePayment } from "@/server-functions/dispute-payment";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { track, captureException } from "@/lib/analytics";

const BALANCE_KEYS_ALL = ["group-balances"] as const;

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  return `${info.symbol}${value}`;
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    month: "short",
    day: "numeric",
  });
}

export type PendingPaymentWithSettlement = PaymentRow & {
  settlement: SettlementRow;
};

export function PendingPaymentCard({
  payment,
  currencyCode,
  currentMemberId,
  groupId,
}: {
  payment: PendingPaymentWithSettlement;
  currencyCode: string;
  currentMemberId: string | undefined;
  groupId: string;
}) {
  const queryClient = useQueryClient();
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: [...BALANCE_KEYS_ALL] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const result = await confirmPayment({ data: { paymentId: payment.id } });
      if (result.error) throw new Error(result.error.message);
      return result.data;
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
      const result = await disputePayment({
        data: { paymentId: payment.id, reason: disputeReason || undefined },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("payment_disputed");
      invalidateAll();
      toast.success("Payment disputed");
      setDisputeOpen(false);
      setDisputeReason("");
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
              via {PAYMENT_METHOD_LABELS[payment.method as PaymentMethod] ?? payment.method}
              {payment.note && ` — "${payment.note}"`}
            </p>
            <p className="text-xs text-fg-muted">{formatDate(payment.createdAt)}</p>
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
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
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
