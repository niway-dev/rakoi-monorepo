import { useState } from "react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  Badge,
  Avatar,
  AvatarFallback,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  DialogDescription,
  Input,
  Label,
  Textarea,
} from "@rakoi/web-ui";
import { ChevronDown, Bell, MessageCircle } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SETTLEMENT_STATUSES, PAYMENT_METHODS } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import type { SettlementRow, PaymentRow } from "@/server-functions/get-group-balances";
import { createSettlement } from "@/server-functions/create-settlement";
import { createPayment } from "@/server-functions/create-payment";
import { sendReminder } from "@/server-functions/collections";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { track, captureException } from "@/lib/analytics";

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    month: "short",
    day: "numeric",
  });
}

const SETTLEMENT_STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  [SETTLEMENT_STATUSES.PENDING]: {
    label: "Pending",
    className: "bg-gold-muted text-gold-400 border-gold-400/20",
  },
  [SETTLEMENT_STATUSES.PARTIALLY_PAID]: {
    label: "Partial",
    className: "bg-accent-muted text-accent border-accent-border",
  },
  [SETTLEMENT_STATUSES.SETTLED]: {
    label: "Settled",
    className: "bg-positive-muted text-positive border-positive-border",
  },
};

const PAYMENT_STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  payment_submitted: {
    label: "Awaiting",
    className: "bg-gold-muted text-gold-400 border-gold-400/20",
  },
  confirmed: {
    label: "Confirmed",
    className: "bg-positive-muted text-positive border-positive-border",
  },
  disputed: {
    label: "Disputed",
    className: "bg-negative-muted text-negative border-negative-border",
  },
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

export function SettlementCard({
  settlement,
  currencyCode,
  currentMemberId,
  groupId,
}: {
  settlement: SettlementRow;
  currencyCode: string;
  currentMemberId: string | undefined;
  groupId?: string;
}) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<string>("");
  const [payNote, setPayNote] = useState("");

  const debtorName = settlement.debtorId === currentMemberId ? "You" : settlement.debtorName;
  const creditorName = settlement.creditorId === currentMemberId ? "You" : settlement.creditorName;
  const debtorInitial = settlement.debtorName?.charAt(0)?.toUpperCase() ?? "?";
  const creditorInitial = settlement.creditorName?.charAt(0)?.toUpperCase() ?? "?";

  const paidAmount = settlement.originalAmount - settlement.remainingAmount;
  const progressPct =
    settlement.originalAmount > 0 ? (paidAmount / settlement.originalAmount) * 100 : 0;
  const isPartial = settlement.status === SETTLEMENT_STATUSES.PARTIALLY_PAID;

  const statusConfig = SETTLEMENT_STATUS_CONFIG[settlement.status] ?? {
    label: settlement.status,
    className: "bg-surface text-fg-muted border-border",
  };

  const hasPayments = settlement.payments.length > 0;
  const isCreditor = currentMemberId === settlement.creditorId;
  const isDebtor = currentMemberId === settlement.debtorId;
  const isSettled = settlement.status === SETTLEMENT_STATUSES.SETTLED;
  const hasActions = !!groupId && (isCreditor || isDebtor) && !isSettled;
  const defaultAmount = (settlement.remainingAmount / 100).toFixed(2);

  const resetForm = () => {
    setPayAmount("");
    setPayMethod("");
    setPayNote("");
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["group-balances"] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const remindMutation = useMutation({
    mutationFn: async () => {
      if (!groupId) throw new Error("Group ID is required");
      const result = await sendReminder({
        data: {
          groupId,
          debtorMemberId: settlement.debtorId,
          amount: settlement.remainingAmount,
        },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success("Reminder sent");
    },
    onError: (err: Error) => {
      captureException(err, { source: "send_reminder", groupId });
      toast.error(err.message || "Failed to send reminder");
    },
  });

  const payMutation = useMutation({
    mutationFn: async () => {
      if (!groupId) throw new Error("Group ID is required");
      const amountCentimos = Math.round(parseFloat(payAmount) * 100);
      if (isNaN(amountCentimos) || amountCentimos <= 0) throw new Error("Invalid amount");
      if (!payMethod) throw new Error("Select a payment method");

      // Create the settlement (debt record)
      const settlementResult = await createSettlement({
        data: {
          groupId,
          debtorId: settlement.debtorId,
          creditorId: settlement.creditorId,
          amount: settlement.remainingAmount,
        },
      });
      if (settlementResult.error) throw new Error(settlementResult.error.message);
      const newSettlement = settlementResult.data!;

      // Create the payment against it
      const paymentResult = await createPayment({
        data: {
          settlementId: newSettlement.id,
          amount: amountCentimos,
          method: payMethod,
          note: payNote || undefined,
        },
      });
      if (paymentResult.error) throw new Error(paymentResult.error.message);
      return paymentResult.data;
    },
    onSuccess: () => {
      track(isCreditor ? "creditor_marked_paid" : "payment_submitted");
      invalidateAll();
      toast.success(isCreditor ? "Marked as paid" : "Payment submitted — awaiting confirmation");
      setPaymentOpen(false);
      resetForm();
    },
    onError: (err: Error) => {
      captureException(err, { source: "create_payment", groupId });
      toast.error(err.message || "Failed to record payment");
    },
  });

  // Build natural language message
  const message = isSettled
    ? isDebtor
      ? `You paid ${creditorName}`
      : isCreditor
        ? `${debtorName} paid You`
        : `${debtorName} paid ${creditorName}`
    : isDebtor
      ? `You need to pay ${creditorName}`
      : isCreditor
        ? `${debtorName} needs to pay You`
        : `${debtorName} needs to pay ${creditorName}`;

  return (
    <Card className={`overflow-hidden ${isDebtor ? "border-negative-border" : ""}`}>
      {/* Main row */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left bg-transparent border-0 p-0 cursor-pointer"
      >
        <CardContent className="p-4 space-y-2.5">
          {/* Top row: avatar + message + status badge */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar size="sm">
                <AvatarFallback
                  className={`font-bold text-xs ${isDebtor ? "bg-negative-muted text-negative" : isCreditor ? "bg-positive-muted text-positive" : "bg-accent-muted text-accent"}`}
                >
                  {isDebtor ? creditorInitial : debtorInitial}
                </AvatarFallback>
              </Avatar>
              <span className="text-xs font-medium text-fg">{message}</span>
            </div>
            <Badge className={`text-[10px] shrink-0 ml-2 ${statusConfig.className}`}>
              {statusConfig.label}
            </Badge>
          </div>

          {/* Hero amount */}
          <p
            className={`font-display font-extrabold text-2xl tracking-tight ${isSettled ? "text-positive" : isDebtor ? "text-negative" : "text-gold-400"}`}
          >
            {formatAmount(
              isSettled ? settlement.originalAmount : settlement.remainingAmount,
              currencyCode,
            )}
          </p>

          {/* Settled: completely paid message */}
          {isSettled && <p className="text-xs text-positive font-medium">Completely paid</p>}

          {/* Progress bar + breakdown for partial payments */}
          {isPartial && (
            <>
              <p className="text-[10px] text-fg-muted">
                {formatAmount(paidAmount, currencyCode)} of{" "}
                {formatAmount(settlement.originalAmount, currencyCode)} paid
              </p>
              <div className="h-1 bg-bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </>
          )}
        </CardContent>
      </button>

      {/* Action buttons — only when groupId is provided */}
      {hasActions && (
        <div className="border-t border-border px-4 py-2.5 flex items-center gap-2">
          {isCreditor && (
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => remindMutation.mutate()}
              disabled={remindMutation.isPending}
              title="Send reminder"
            >
              <Bell className="h-3.5 w-3.5" />
            </Button>
          )}
          {isCreditor && (
            <Button
              variant="outline"
              size="icon-sm"
              title="Send WhatsApp reminder"
              onClick={() => {
                const otherName = isCreditor ? settlement.debtorName : settlement.creditorName;
                const amount = formatAmount(settlement.remainingAmount, currencyCode);
                const text = `Hey ${otherName}, you owe ${amount} on Rakoi. Can you pay when you get a chance?`;
                window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
              }}
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </Button>
          )}
          <Dialog
            open={paymentOpen}
            onOpenChange={(open) => {
              setPaymentOpen(open);
              if (open) {
                setPayAmount(defaultAmount);
              } else {
                resetForm();
              }
            }}
          >
            <DialogTrigger
              render={
                <Button variant="positive" size="sm">
                  {isCreditor ? "Mark Paid" : "Pay"}
                </Button>
              }
            />
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{isCreditor ? "Mark as Paid" : "Submit Payment"}</DialogTitle>
                <DialogDescription>
                  {isCreditor
                    ? `Confirm that ${debtorName} paid you`
                    : `Record your payment to ${creditorName}`}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div>
                  <Label htmlFor="pay-amount">Amount</Label>
                  <Input
                    id="pay-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={defaultAmount}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder={defaultAmount}
                  />
                  <p className="text-xs text-fg-muted mt-1">
                    Max: {formatAmount(settlement.remainingAmount, currencyCode)}
                  </p>
                </div>

                <div>
                  <Label>Payment Method</Label>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                      <Button
                        key={value}
                        variant={payMethod === value ? "default" : "outline"}
                        size="sm"
                        onClick={() => setPayMethod(value)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div>
                  <Label htmlFor="pay-note">Note (optional)</Label>
                  <Textarea
                    id="pay-note"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="e.g., Sent via Yape at 3pm"
                    rows={2}
                  />
                </div>
              </div>

              <DialogFooter>
                <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
                <Button
                  variant="positive"
                  onClick={() => payMutation.mutate()}
                  disabled={payMutation.isPending || !payMethod || !payAmount}
                >
                  {payMutation.isPending
                    ? "..."
                    : isCreditor
                      ? "Confirm Payment"
                      : "Submit Payment"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {/* Expanded: payment history */}
      {expanded && hasPayments && (
        <div className="border-t border-border px-4 py-3 space-y-2">
          <p className="text-[10px] uppercase tracking-widest text-fg-muted font-bold">Payments</p>
          {settlement.payments.map((payment) => (
            <PaymentHistoryRow key={payment.id} payment={payment} currencyCode={currencyCode} />
          ))}
        </div>
      )}

      {/* Expand indicator when there are payments */}
      {hasPayments && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="w-full flex items-center justify-between px-4 py-2 border-t border-border text-xs text-fg-muted bg-transparent cursor-pointer hover:bg-surface-hover transition-colors"
        >
          <span>
            {settlement.payments.length} payment{settlement.payments.length > 1 ? "s" : ""} recorded
          </span>
          <ChevronDown
            className={`size-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        </button>
      )}
    </Card>
  );
}

function PaymentHistoryRow({
  payment,
  currencyCode,
}: {
  payment: PaymentRow;
  currencyCode: string;
}) {
  const statusConfig = PAYMENT_STATUS_CONFIG[payment.status] ?? {
    label: payment.status,
    className: "bg-surface text-fg-muted border-border",
  };

  return (
    <div className="flex items-center justify-between py-1.5 px-2.5 bg-surface-hover/50 rounded-lg text-xs">
      <div className="flex items-center gap-2">
        <Badge className={`text-[10px] ${statusConfig.className}`}>{statusConfig.label}</Badge>
        <span className="font-medium text-fg">{formatAmount(payment.amount, currencyCode)}</span>
        <span className="text-fg-muted">
          {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
        </span>
      </div>
      <span className="text-fg-muted">{formatDate(payment.createdAt)}</span>
    </div>
  );
}
