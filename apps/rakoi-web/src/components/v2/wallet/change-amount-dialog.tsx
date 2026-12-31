import { useId, useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import type { PendingBillCardRow } from "@rakoi/api-contract";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from "@rakoi/web-ui/v2";
import { formatAmountInput, toMinor } from "../add/expense-model";
import { MoneyInput } from "../add/money-input";
import { dialogStyles } from "../shell/dialog-styles";
import { formatShellMoney } from "../shell/money";

const styles = stylex.create({
  amount: {
    backgroundColor: "transparent",
    borderColor: brand.borderStrong,
    borderRadius: 12,
    borderStyle: "solid",
    borderWidth: 1,
    color: colors.foreground,
    fontFamily: typography.fontSans,
    fontSize: 16,
    fontVariantNumeric: "tabular-nums",
    height: 44,
    paddingInline: 12,
  },
});

export type AmountChange = { amountOverride: number | null; note: string | null };

/** Sets what a bill costs this month only. */
export function ChangeAmountDialog({
  bill,
  isSaving,
  onSave,
  onClose,
}: {
  bill: PendingBillCardRow;
  isSaving: boolean;
  onSave: (change: AmountChange) => void;
  onClose: () => void;
}) {
  const t = useTranslations("walletMonth");
  const tCommon = useTranslations("common");
  const id = useId();
  const [amount, setAmount] = useState(() => formatAmountInput(bill.amount, bill.currency));
  const [note, setNote] = useState(bill.note ?? "");
  const minor = toMinor(amount, bill.currency);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (minor <= 0 || isSaving) return;
    onSave({
      // The usual amount is no override.
      amountOverride: minor === bill.baseAmount ? null : minor,
      note: note.trim() || null,
    });
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !isSaving && onClose()}>
      <DialogContent closeLabel={tCommon("close")} style={dialogStyles.content}>
        <form onSubmit={submit} {...stylex.props(dialogStyles.form)}>
          <DialogHeader>
            <DialogTitle>{t("amountTitle")}</DialogTitle>
            <DialogDescription>
              {t("amountHint", {
                name: bill.name,
                amount: formatShellMoney(bill.baseAmount, bill.currency),
              })}
            </DialogDescription>
          </DialogHeader>
          <div {...stylex.props(dialogStyles.field)}>
            <Label htmlFor={`${id}-amount`}>{t("amountLabel")}</Label>
            <MoneyInput
              id={`${id}-amount`}
              value={amount}
              currency={bill.currency}
              onValueChange={setAmount}
              {...stylex.props(styles.amount)}
            />
          </div>
          <div {...stylex.props(dialogStyles.field)}>
            <Label htmlFor={`${id}-note`}>{t("note")}</Label>
            <Input
              id={`${id}-note`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              autoComplete="off"
              style={dialogStyles.control}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSaving || minor <= 0} style={dialogStyles.button}>
              {isSaving ? t("saving") : t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
