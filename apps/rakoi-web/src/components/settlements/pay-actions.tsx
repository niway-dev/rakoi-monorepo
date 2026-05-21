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
import { api } from "@/lib/api-client";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { track, captureException } from "@/lib/analytics";
import { useTranslations } from "@rakoi/i18n";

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
  const t = useTranslations("settlements");
  const tCommon = useTranslations("common");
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

  const remindMutation = useMutation({
    mutationFn: async () => {
      const result = await api.payments.sendReminder({ groupId, debtorMemberId: debtorId, amount });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => toast.success(t("payActions.reminderSent")),
    onError: (err: Error) => {
      captureException(err, { source: "send_reminder", groupId });
      toast.error(err.message || t("payActions.reminderFailed"));
    },
  });

  const payMutation = useMutation({
    mutationFn: async () => {
      const amountCentimos = Math.round(parseFloat(payAmount) * 100);
      if (Number.isNaN(amountCentimos) || amountCentimos <= 0)
        throw new Error(t("payActions.invalidAmount"));
      if (!payMethod) throw new Error(t("payActions.selectMethod"));
      const settlement = await api.groups.createSettlement({
        groupId,
        debtorId,
        creditorId,
        amount,
      });
      if (settlement.error) throw new Error(settlement.error.message);
      const payment = await api.groups.createPayment({
        groupId,
        settlementId: settlement.data!.id,
        amount: amountCentimos,
        method: payMethod,
        note: payNote || undefined,
      });
      if (payment.error) throw new Error(payment.error.message);
      return payment.data;
    },
    onSuccess: () => {
      track(isCreditor ? "creditor_marked_paid" : "payment_submitted");
      invalidateAll();
      toast.success(isCreditor ? t("payActions.markedPaid") : t("payActions.paymentSubmitted"));
      setPaymentOpen(false);
      setPayAmount("");
      setPayMethod("");
      setPayNote("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "create_payment", groupId });
      toast.error(err.message || t("payActions.payFailed"));
    },
  });

  const isCreditor = currentMemberId === creditorId;
  const isDebtor = currentMemberId === debtorId;
  if (isSettled || (!isCreditor && !isDebtor)) return null;

  const defaultAmount = (amount / 100).toFixed(2);

  return (
    <div className="border-t border-border px-4 py-2.5 flex items-center gap-2">
      {isCreditor && (
        <>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => remindMutation.mutate()}
            disabled={remindMutation.isPending}
            title={t("payActions.sendReminder")}
          >
            <Bell className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            title={t("payActions.sendWhatsapp")}
            onClick={() => {
              const text = t("payActions.whatsappReminder", {
                name: debtorName,
                amount: formatAmount(amount, currencyCode),
              });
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
            <Button variant="positive" size="sm" data-testid="settle-trigger">
              {isCreditor ? t("payActions.markPaid") : t("payActions.pay")}
            </Button>
          }
        />
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isCreditor ? t("payActions.markAsPaid") : t("payActions.submitPayment")}
            </DialogTitle>
            <DialogDescription>
              {isCreditor
                ? t("payActions.confirmPaidDesc", { name: debtorName })
                : t("payActions.recordPaymentDesc", { name: creditorName })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="pay-amount">{t("payActions.amount")}</Label>
              <Input
                id="pay-amount"
                data-testid="settle-amount"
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
              <Label>{t("payActions.paymentMethod")}</Label>
              <div className="flex flex-wrap gap-2 mt-1.5">
                {Object.entries(paymentMethodLabels).map(([value, label]) => (
                  <Button
                    key={value}
                    variant={payMethod === value ? "default" : "outline"}
                    size="sm"
                    data-testid={`pay-method-${value}`}
                    onClick={() => setPayMethod(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="pay-note">{t("payActions.noteLabel")}</Label>
              <Textarea
                id="pay-note"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder={t("payActions.notePlaceholder")}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              {t("payActions.cancel")}
            </DialogClose>
            <Button
              variant="positive"
              data-testid="settle-confirm"
              onClick={() => payMutation.mutate()}
              disabled={payMutation.isPending || !payMethod || !payAmount}
            >
              {payMutation.isPending
                ? tCommon("loading")
                : isCreditor
                  ? t("payActions.confirmPayment")
                  : t("payActions.submitPayment")}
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
  const t = useTranslations("settlements");
  const tCommon = useTranslations("common");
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
      if (!method) throw new Error(t("payActions.selectMethod"));
      const totalCentimos = Math.round(parseFloat(payAmount) * 100);
      if (Number.isNaN(totalCentimos) || totalCentimos <= 0)
        throw new Error(t("payActions.invalidAmount"));
      if (totalCentimos > totalAmount) throw new Error(t("payActions.exceedsTotal"));
      const allocations = distributeProportional(totalCentimos);
      const results = await Promise.allSettled(
        components.map(async (c, idx) => {
          const componentAmount = allocations[idx]!;
          if (componentAmount <= 0) return null;
          const settlement = await api.groups.createSettlement({
            groupId,
            debtorId: c.pairDebt.debtorId,
            creditorId: c.pairDebt.creditorId,
            amount: c.amountAbsorbed,
          });
          if (settlement.error) throw new Error(settlement.error.message);
          const payment = await api.groups.createPayment({
            groupId,
            settlementId: settlement.data!.id,
            amount: componentAmount,
            method,
            note: note || undefined,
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
        toast.success(t("payActions.paymentsSubmitted", { ok: String(ok) }));
      } else {
        toast.info(t("payActions.paymentsPartial", { ok: String(ok), total: String(ok + failed) }));
      }
      setOpen(false);
      setMethod("");
      setNote("");
      setPayAmount(defaultTotalAmount);
    },
    onError: (err: Error) => {
      captureException(err, { source: "pay_optimized", groupId });
      toast.error(err.message || t("payActions.submitFailed"));
    },
  });

  if (!isCurrentUserDebtor && !components.some((c) => c.pairDebt.creditorId === currentMemberId)) {
    return null;
  }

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
            <Button variant="positive" size="sm" data-testid="settle-trigger">
              {isCurrentUserDebtor
                ? t("payActions.payWithAmount", { amount: formatAmount(totalAmount, currencyCode) })
                : t("payActions.markPaid")}
            </Button>
          }
        />
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("payActions.consolidatedTitle")}</DialogTitle>
            <DialogDescription>
              {t("payActions.consolidatedDesc", {
                amount: formatAmount(totalAmount, currencyCode),
                creditorName,
                count: String(components.length),
                debts: components.length !== 1 ? t("payActions.debts") : t("payActions.debt"),
              })}
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-1 text-xs text-fg-secondary">
            {components.map((c) => (
              <li key={c.pairDebt.id} className="flex justify-between">
                <span>
                  {c.pairDebt.debtorName} → {c.pairDebt.creditorName}
                  {!c.isDirect && (
                    <span className="text-gold-400 ml-1">{t("payActions.redirected")}</span>
                  )}
                </span>
                <span className="font-mono tabular-nums">
                  {formatAmount(c.amountAbsorbed, currencyCode)}
                </span>
              </li>
            ))}
          </ul>
          <div>
            <Label htmlFor="opt-amount">{t("payActions.amount")}</Label>
            <Input
              id="opt-amount"
              data-testid="settle-amount"
              type="number"
              step="0.01"
              min="0.01"
              max={defaultTotalAmount}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder={defaultTotalAmount}
            />
            <p className="text-xs text-fg-muted mt-1">
              {t("payActions.partialNote", { max: formatAmount(totalAmount, currencyCode) })}
            </p>
          </div>
          <div>
            <Label>{t("payActions.paymentMethod")}</Label>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {Object.entries(paymentMethodLabels).map(([value, label]) => (
                <Button
                  key={value}
                  variant={method === value ? "default" : "outline"}
                  size="sm"
                  data-testid={`pay-method-${value}`}
                  onClick={() => setMethod(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="opt-note">{t("payActions.noteLabel")}</Label>
            <Textarea
              id="opt-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("payActions.notePlaceholder")}
              rows={2}
            />
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              {t("payActions.cancel")}
            </DialogClose>
            <Button
              variant="positive"
              data-testid="settle-confirm"
              onClick={() => payMutation.mutate()}
              disabled={payMutation.isPending || !method || !payAmount}
            >
              {payMutation.isPending ? tCommon("loading") : t("payActions.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
