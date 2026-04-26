// apps/rakoi-web/src/components/settlements/pay-actions.tsx
import { useState } from "react";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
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
import { Bell, MessageCircle } from "lucide-react";
import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import { createSettlement } from "@/server-functions/create-settlement";
import { createPayment } from "@/server-functions/create-payment";
import { sendReminder } from "@/server-functions/collections";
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

export type PayActionsProps = {
  groupId: string;
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  amount: number;
  currencyCode: string;
  currentMemberId: string | undefined;
  isSettled: boolean;
};

export function PayActions(props: PayActionsProps) {
  const {
    groupId,
    debtorId,
    debtorName,
    creditorId,
    creditorName,
    amount,
    currencyCode,
    currentMemberId,
    isSettled,
  } = props;

  const queryClient = useQueryClient();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("");
  const [payNote, setPayNote] = useState("");

  const isCreditor = currentMemberId === creditorId;
  const isDebtor = currentMemberId === debtorId;
  if (isSettled || (!isCreditor && !isDebtor)) return null;

  const defaultAmount = (amount / 100).toFixed(2);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["group-balances"] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const remindMutation = useMutation({
    mutationFn: async () => {
      const result = await sendReminder({
        data: { groupId, debtorMemberId: debtorId, amount },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => toast.success("Reminder sent"),
    onError: (err: Error) => {
      captureException(err, { source: "send_reminder", groupId });
      toast.error(err.message || "Failed to send reminder");
    },
  });

  const payMutation = useMutation({
    mutationFn: async () => {
      const amountCentimos = Math.round(parseFloat(payAmount) * 100);
      if (Number.isNaN(amountCentimos) || amountCentimos <= 0) throw new Error("Invalid amount");
      if (!payMethod) throw new Error("Select a payment method");
      const settlement = await createSettlement({
        data: { groupId, debtorId, creditorId, amount },
      });
      if (settlement.error) throw new Error(settlement.error.message);
      const payment = await createPayment({
        data: {
          settlementId: settlement.data!.id,
          amount: amountCentimos,
          method: payMethod,
          note: payNote || undefined,
        },
      });
      if (payment.error) throw new Error(payment.error.message);
      return payment.data;
    },
    onSuccess: () => {
      track(isCreditor ? "creditor_marked_paid" : "payment_submitted");
      invalidateAll();
      toast.success(isCreditor ? "Marked as paid" : "Payment submitted — awaiting confirmation");
      setPaymentOpen(false);
      setPayAmount("");
      setPayMethod("");
      setPayNote("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "create_payment", groupId });
      toast.error(err.message || "Failed to record payment");
    },
  });

  return (
    <div className="border-t border-border px-4 py-2.5 flex items-center gap-2">
      {isCreditor && (
        <>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => remindMutation.mutate()}
            disabled={remindMutation.isPending}
            title="Send reminder"
          >
            <Bell className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            title="Send WhatsApp reminder"
            onClick={() => {
              const text = `Hey ${debtorName}, you owe ${formatAmount(amount, currencyCode)} on Rakoi. Can you pay when you get a chance?`;
              window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
            }}
          >
            <MessageCircle className="h-3.5 w-3.5" />
          </Button>
        </>
      )}
      <Dialog
        open={paymentOpen}
        onOpenChange={(open) => {
          setPaymentOpen(open);
          if (open) setPayAmount(defaultAmount);
          else {
            setPayAmount("");
            setPayMethod("");
            setPayNote("");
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
                Max: {formatAmount(amount, currencyCode)}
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
              {payMutation.isPending ? "..." : isCreditor ? "Confirm Payment" : "Submit Payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
