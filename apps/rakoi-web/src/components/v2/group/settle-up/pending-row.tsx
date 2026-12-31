import * as stylex from "@stylexjs/stylex";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "@rakoi/i18n";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, radius } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button, toast } from "@rakoi/web-ui/v2";
import { useGroupRefresh } from "@/hooks/use-group-refresh";
import { captureException, track } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { dialogStyles } from "../../shell/dialog-styles";
import { formatShellMoney } from "../../shell/money";
import { LocalDay } from "../local-day";
import { errorKey } from "./error-key";
import { METHOD_KEYS } from "./method-labels";
import type { PaymentEntry } from "./settle-model";

const styles = stylex.create({
  root: {
    // Plain fill: the confirm button is tinted and would vanish into a tinted box.
    backgroundColor: colors.card,
    borderColor: brand.textAccent,
    borderRadius: radius.button,
    borderStyle: "solid",
    borderWidth: 1,
    color: colors.foreground,
    display: "flex",
    flexDirection: "column",
    gap: 8,
    padding: 12,
  },
  says: {
    fontWeight: 600,
    margin: 0,
    overflowWrap: "anywhere",
  },
  detail: {
    color: colors.mutedForeground,
    fontSize: 13,
    margin: 0,
    overflowWrap: "anywhere",
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
});

/** A payment someone says they made to me: it counts once I say so. */
export function PendingRow({
  groupId,
  payment,
  name,
  onDispute,
}: {
  groupId: string;
  payment: PaymentEntry;
  /** Who says they paid. */
  name: string;
  onDispute: () => void;
}) {
  const t = useTranslations("settleUp");
  const { locale } = useLocale();
  const refresh = useGroupRefresh();

  const confirm = useMutation({
    mutationFn: async () => {
      const result = await api.payments.confirmPayment({ paymentId: payment.id });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => {
      track("payment_confirmed");
      toast.success(t("confirmed"));
    },
    onError: (error: Error) => {
      captureException(error, { source: "confirm_payment", groupId });
      toast.error(t(errorKey(error, "confirmFailed")));
    },
    onSettled: refresh,
  });

  const method = METHOD_KEYS[payment.method];

  return (
    <div data-testid="pending-payment" {...stylex.props(styles.root)}>
      <p {...stylex.props(styles.says)}>
        {t("says", { name, amount: formatShellMoney(payment.amount, payment.currency) })}
      </p>
      <p {...stylex.props(styles.detail)}>
        {method ? t(method) : payment.method}
        {" · "}
        <LocalDay iso={payment.createdAt} locale={locale} />
        {payment.note ? ` · “${payment.note}”` : null}
      </p>
      <div {...stylex.props(styles.actions)}>
        <Button
          disabled={confirm.isPending}
          onClick={() => confirm.mutate()}
          style={dialogStyles.button}
        >
          {t("yes")}
        </Button>
        <Button
          variant="outline"
          disabled={confirm.isPending}
          onClick={onDispute}
          style={dialogStyles.button}
        >
          {t("dispute")}
        </Button>
      </div>
    </div>
  );
}
