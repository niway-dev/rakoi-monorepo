import { useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import {
  Button,
  Label,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Textarea,
  toast,
} from "@rakoi/web-ui/v2";
import { useGroupRefresh } from "@/hooks/use-group-refresh";
import { captureException, track } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { dialogStyles } from "../../shell/dialog-styles";
import { formatShellMoney } from "../../shell/money";
import { errorKey } from "./error-key";
import type { PaymentEntry } from "./settle-model";

type DisputeSheetProps = {
  groupId: string;
  payment: PaymentEntry;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function DisputeSheet({ open, onOpenChange, ...props }: DisputeSheetProps) {
  const tCommon = useTranslations("common");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel={tCommon("close")} style={dialogStyles.content}>
        {/* Keyed, because a closing sheet is still mounted for the next payment. */}
        <DisputeForm key={props.payment.id} {...props} onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function DisputeForm({
  groupId,
  payment,
  name,
  onDone,
}: Omit<DisputeSheetProps, "open" | "onOpenChange"> & { onDone: () => void }) {
  const t = useTranslations("settleUp");
  const refresh = useGroupRefresh();
  const [reason, setReason] = useState("");

  const dispute = useMutation({
    mutationFn: async () => {
      const result = await api.payments.disputePayment({
        paymentId: payment.id,
        reason: reason.trim() || undefined,
      });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => {
      track("payment_disputed");
      toast.success(t("disputed"));
      onDone();
    },
    onError: (error: Error) => {
      captureException(error, { source: "dispute_payment", groupId });
      toast.error(t(errorKey(error, "disputeFailed")));
    },
    onSettled: refresh,
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!dispute.isPending) dispute.mutate();
  };

  return (
    <form onSubmit={submit} {...stylex.props(dialogStyles.form)}>
      <SheetHeader>
        <SheetTitle>{t("disputeTitle")}</SheetTitle>
        <SheetDescription>
          {t("disputeDesc", { name, amount: formatShellMoney(payment.amount, payment.currency) })}
        </SheetDescription>
      </SheetHeader>
      <div {...stylex.props(dialogStyles.field)}>
        <Label htmlFor="dispute-reason">{t("reason")}</Label>
        <Textarea
          id="dispute-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={t("reasonPlaceholder")}
          rows={2}
        />
      </div>
      <Button
        type="submit"
        variant="destructive"
        disabled={dispute.isPending}
        style={dialogStyles.button}
      >
        {t("disputeConfirm")}
      </Button>
    </form>
  );
}
