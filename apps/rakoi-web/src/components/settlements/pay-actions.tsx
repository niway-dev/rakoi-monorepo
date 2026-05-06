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
import type { ConsolidationComponent } from "@/lib/balances";
import { Bell, MessageCircle } from "lucide-react";
import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import { createSettlement } from "@/server-functions/create-settlement";
import { createPayment } from "@/server-functions/create-payment";
import { sendReminder } from "@/server-functions/send-reminder";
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

export type OptimizedPayActionsProps = {
  groupId: string;
  components: ConsolidationComponent[];
  totalAmount: number;
  creditorName: string;
  currencyCode: string;
  currentMemberId: string | undefined;
  isCurrentUserDebtor: boolean;
};

export function OptimizedPayActions(props: OptimizedPayActionsProps) {
  const {
    groupId,
    components,
    totalAmount,
    creditorName,
    currencyCode,
    currentMemberId,
    isCurrentUserDebtor,
  } = props;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");
  const defaultTotalAmount = (totalAmount / 100).toFixed(2);
  const [payAmount, setPayAmount] = useState(defaultTotalAmount);

  if (!isCurrentUserDebtor && !components.some((c) => c.pairDebt.creditorId === currentMemberId)) {
    return null;
  }

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["group-balances"] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const distributeProportional = (totalCentimos: number): number[] => {
    if (totalCentimos === totalAmount) {
      return components.map((c) => c.amountAbsorbed);
    }
    const allocated: number[] = [];
    for (let i = 0; i < components.length - 1; i++) {
      const c = components[i]!;
      allocated.push(Math.round((c.amountAbsorbed * totalCentimos) / totalAmount));
    }
    const remainder = totalCentimos - allocated.reduce((sum, n) => sum + n, 0);
    allocated.push(remainder);
    return allocated;
  };

  const payMutation = useMutation({
    mutationFn: async () => {
      if (!method) throw new Error("Select a payment method");
      const totalCentimos = Math.round(parseFloat(payAmount) * 100);
      if (Number.isNaN(totalCentimos) || totalCentimos <= 0) throw new Error("Invalid amount");
      if (totalCentimos > totalAmount) throw new Error("Amount exceeds total");
      const allocations = distributeProportional(totalCentimos);
      const results = await Promise.allSettled(
        components.map(async (c, idx) => {
          const componentAmount = allocations[idx]!;
          if (componentAmount <= 0) return null;
          const settlement = await createSettlement({
            data: {
              groupId,
              debtorId: c.pairDebt.debtorId,
              creditorId: c.pairDebt.creditorId,
              amount: c.amountAbsorbed,
            },
          });
          if (settlement.error) throw new Error(settlement.error.message);
          const payment = await createPayment({
            data: {
              settlementId: settlement.data!.id,
              amount: componentAmount,
              method,
              note: note || undefined,
            },
          });
          if (payment.error) throw new Error(payment.error.message);
          return payment.data;
        }),
      );
      const ok = results.filter((r) => r.status === "fulfilled" && r.value !== null).length;
      const failed = results.filter((r) => r.status === "rejected").length;
      return { ok, failed };
    },
    onSuccess: ({ ok, failed }) => {
      track("settlements_pay_optimized");
      invalidateAll();
      if (failed === 0) {
        toast.success(`${ok} payment${ok !== 1 ? "s" : ""} submitted — awaiting confirmation`);
      } else {
        toast.info(`${ok} of ${ok + failed} payments submitted — please review`);
      }
      setOpen(false);
      setMethod("");
      setNote("");
      setPayAmount(defaultTotalAmount);
    },
    onError: (err: Error) => {
      captureException(err, { source: "pay_optimized", groupId });
      toast.error(err.message || "Failed to submit payments");
    },
  });

  return (
    <div className="border-t border-border px-4 py-2.5 flex items-center gap-2">
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setPayAmount(defaultTotalAmount);
        }}
      >
        <DialogTrigger
          render={
            <Button variant="positive" size="sm">
              {isCurrentUserDebtor ? `Pay ${formatAmount(totalAmount, currencyCode)}` : "Mark Paid"}
            </Button>
          }
        />
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm consolidated payment</DialogTitle>
            <DialogDescription>
              You are paying up to {formatAmount(totalAmount, currencyCode)} to {creditorName}. This
              settles {components.length} real debt{components.length !== 1 ? "s" : ""}:
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-1 text-xs text-fg-secondary">
            {components.map((c) => (
              <li key={c.pairDebt.id} className="flex justify-between">
                <span>
                  {c.pairDebt.debtorName} → {c.pairDebt.creditorName}
                  {!c.isDirect && <span className="text-gold-400 ml-1">(redirected)</span>}
                </span>
                <span className="font-mono tabular-nums">
                  {formatAmount(c.amountAbsorbed, currencyCode)}
                </span>
              </li>
            ))}
          </ul>
          <div>
            <Label htmlFor="opt-amount">Amount</Label>
            <Input
              id="opt-amount"
              type="number"
              step="0.01"
              min="0.01"
              max={defaultTotalAmount}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder={defaultTotalAmount}
            />
            <p className="text-xs text-fg-muted mt-1">
              Max: {formatAmount(totalAmount, currencyCode)} · Partial amounts are split across the
              debts above proportionally.
            </p>
          </div>
          <div>
            <Label>Payment Method</Label>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                <Button
                  key={value}
                  variant={method === value ? "default" : "outline"}
                  size="sm"
                  onClick={() => setMethod(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="opt-note">Note (optional)</Label>
            <Textarea
              id="opt-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Sent via Yape at 3pm"
              rows={2}
            />
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button
              variant="positive"
              onClick={() => payMutation.mutate()}
              disabled={payMutation.isPending || !method || !payAmount}
            >
              {payMutation.isPending ? "..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
