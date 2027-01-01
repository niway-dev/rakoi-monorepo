import { useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import { parseMoneyInput } from "@rakoi/i18n/money";
import { PAYMENT_METHODS, type Currency } from "@rakoi/domain/constants";
import { CURRENCY_EXPONENT, type CurrencyCode } from "@rakoi/domain/money";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import {
  Button,
  Input,
  Label,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Textarea,
  toast,
} from "@rakoi/web-ui";
import { useGroupRefresh } from "@/hooks/use-group-refresh";
import { captureException, track } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { dialogStyles } from "../../shell/dialog-styles";
import { formatShellMoney } from "../../shell/money";
import { errorKey } from "./error-key";
import { METHOD_KEYS } from "./method-labels";
import type { DebtRow } from "./settle-model";

const styles = stylex.create({
  hint: {
    color: colors.mutedForeground,
    fontSize: 13,
    margin: 0,
  },
  error: {
    color: colors.destructive,
    fontSize: 13,
    margin: 0,
  },
  group: {
    borderWidth: 0,
    margin: 0,
    padding: 0,
  },
  legend: {
    fontSize: 13,
    fontWeight: 500,
    marginBottom: 6,
    padding: 0,
  },
  methods: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  reminders: {
    borderTopColor: colors.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    paddingTop: 16,
  },
});

type RecordSheetProps = {
  groupId: string;
  /** The debt being recorded, one of the current member's. */
  debt: DebtRow;
  /** First names of the other person. */
  name: string;
  /** Whether the server can notify the debtor. */
  canRemindInApp: boolean;
  /** The creditor has no account, so nobody can confirm a payment to them. */
  noAccount: boolean;
  /** The balances no longer hold this debt. */
  gone: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function RecordSheet({ open, onOpenChange, ...props }: RecordSheetProps) {
  const tCommon = useTranslations("common");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel={tCommon("close")} style={dialogStyles.content}>
        {/* Keyed, because a closing sheet is still mounted for the next debt. */}
        <RecordForm key={props.debt.key} {...props} onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function RecordForm({
  groupId,
  debt,
  name,
  canRemindInApp,
  noAccount,
  gone,
  onDone,
}: Omit<RecordSheetProps, "open" | "onOpenChange"> & { onDone: () => void }) {
  const t = useTranslations("settleUp");
  const refresh = useGroupRefresh();
  const { currency, recordableMinor } = debt;
  const exponent = CURRENCY_EXPONENT[currency as CurrencyCode];
  // Follows the debt until something is typed.
  const [typed, setTyped] = useState<string | null>(null);
  const amount = typed ?? (recordableMinor / 10 ** exponent).toFixed(exponent);
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");

  const isCreditor = debt.role === "creditor";
  const money = (minor: number) => formatShellMoney(minor, currency);
  const nothingLeft = gone || recordableMinor === 0;
  const outstandingMinor = debt.amountMinor - debt.pendingMinor;

  let amountMinor = 0;
  try {
    amountMinor = parseMoneyInput(amount, currency as CurrencyCode);
  } catch {
    // Stays 0, which reads as not a valid amount.
  }
  const amountError = nothingLeft
    ? null
    : amountMinor <= 0
      ? t("invalidAmount")
      : amountMinor > recordableMinor
        ? t("overAmount", { amount: money(recordableMinor) })
        : null;

  const record = useMutation({
    mutationFn: async () => {
      // The record is sized to the whole debt; the payment may be a part of it.
      const settlement = await api.groups.createSettlement({
        groupId,
        debtorId: debt.fromId,
        creditorId: debt.toId,
        amount: debt.amountMinor,
        fromCurrency: currency as CurrencyCode,
      });
      if (settlement.error) throw new Error(settlement.error.message);
      const payment = await api.groups.createPayment({
        groupId,
        settlementId: settlement.data!.id,
        amount: amountMinor,
        method,
        note: note.trim() || undefined,
      });
      if (payment.error) throw new Error(payment.error.message);
    },
    onSuccess: () => {
      track(isCreditor ? "creditor_marked_paid" : "payment_submitted");
      // Recorded from the simplified list, the fewest payments that settle all.
      track("settlements_pay_optimized");
      toast.success(
        isCreditor ? t("markedPaid") : t(noAccount ? "submittedNoAccount" : "submitted", { name }),
      );
      onDone();
    },
    onError: (error: Error) => {
      captureException(error, { source: "create_payment", groupId });
      toast.error(t(errorKey(error, "recordFailed")));
    },
    // Also after a refusal: it may mean the figures on screen are stale.
    onSettled: refresh,
  });

  const remind = useMutation({
    mutationFn: async () => {
      const result = await api.payments.sendReminder({
        groupId,
        debtorMemberId: debt.fromId,
        amount: outstandingMinor,
        // `canRemindInApp` holds the button back when the debtor cannot be reached.
        currency: currency as Currency,
      });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => toast.success(t("reminderSent")),
    onError: (error: Error) => {
      captureException(error, { source: "send_reminder", groupId });
      toast.error(t(errorKey(error, "reminderFailed")));
    },
  });

  const openWhatsApp = () => {
    const message = t("whatsappText", {
      name,
      amount: money(outstandingMinor),
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener");
  };

  const ready = !nothingLeft && method !== "" && amountError === null && !record.isPending;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (ready) record.mutate();
  };

  return (
    <>
      <form onSubmit={submit} noValidate {...stylex.props(dialogStyles.form)}>
        <SheetHeader>
          <SheetTitle>
            {t(isCreditor ? "sheetTitleCreditor" : "sheetTitleDebtor", { name })}
          </SheetTitle>
          <SheetDescription>
            {isCreditor
              ? t("sheetDescCreditor")
              : t(noAccount ? "sheetDescDebtorNoAccount" : "sheetDescDebtor", { name })}
          </SheetDescription>
        </SheetHeader>

        <div {...stylex.props(dialogStyles.field)}>
          <Label htmlFor="settle-amount">{t("amount", { currency })}</Label>
          <Input
            id="settle-amount"
            data-testid="settle-amount"
            inputMode={exponent > 0 ? "decimal" : "numeric"}
            autoComplete="off"
            value={amount}
            onChange={(event) => setTyped(event.target.value)}
            aria-invalid={amountError !== null}
            aria-describedby={amountError ? "settle-amount-error" : "settle-amount-hint"}
            style={dialogStyles.control}
          />
          {amountError ? (
            <p id="settle-amount-error" {...stylex.props(styles.error)}>
              {amountError}
            </p>
          ) : (
            <p id="settle-amount-hint" {...stylex.props(styles.hint)}>
              {nothingLeft ? t("nothingLeft") : t("upTo", { amount: money(recordableMinor) })}
            </p>
          )}
          {debt.limited && !nothingLeft && (
            <p {...stylex.props(styles.hint)}>
              {t("limitedNote", { amount: money(recordableMinor) })}
            </p>
          )}
        </div>

        <fieldset {...stylex.props(styles.group)}>
          <legend {...stylex.props(styles.legend)}>{t("method")}</legend>
          <div {...stylex.props(styles.methods)}>
            {Object.values(PAYMENT_METHODS).map((value) => (
              <Button
                key={value}
                type="button"
                variant={method === value ? "default" : "outline"}
                aria-pressed={method === value}
                data-testid={`pay-method-${value}`}
                onClick={() => setMethod(value)}
                style={dialogStyles.button}
              >
                {t(METHOD_KEYS[value]!)}
              </Button>
            ))}
          </div>
        </fieldset>

        <div {...stylex.props(dialogStyles.field)}>
          <Label htmlFor="settle-note">{t("note")}</Label>
          <Textarea
            id="settle-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t("notePlaceholder")}
            rows={2}
          />
        </div>

        <Button
          type="submit"
          disabled={!ready}
          data-testid="settle-confirm"
          style={dialogStyles.button}
        >
          {t(isCreditor ? "confirmCreditor" : "confirmDebtor")}
        </Button>
      </form>

      {isCreditor && !gone && outstandingMinor > 0 && (
        <div {...stylex.props(styles.reminders)}>
          {canRemindInApp && (
            <Button
              variant="outline"
              disabled={remind.isPending}
              onClick={() => remind.mutate()}
              style={dialogStyles.button}
            >
              {t("remind")}
            </Button>
          )}
          <Button variant="outline" onClick={openWhatsApp} style={dialogStyles.button}>
            {t("whatsapp")}
          </Button>
        </div>
      )}
    </>
  );
}
