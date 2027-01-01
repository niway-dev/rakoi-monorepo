import { useId, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button } from "@rakoi/web-ui/v2";
import { formatShellMoney } from "../../shell/money";
import { LocalDay } from "../local-day";
import { METHOD_KEYS } from "./method-labels";
import type { PaymentEntry } from "./settle-model";

const styles = stylex.create({
  toggle: {
    alignSelf: "flex-start",
    gap: 6,
    height: 44,
    // The label lines up with the rows; the hover fill keeps room around it.
    marginInlineStart: -12,
    paddingInline: 12,
  },
  list: {
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
  row: {
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    overflowWrap: "anywhere",
    paddingBlock: 10,
  },
  head: {
    display: "flex",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "space-between",
  },
  detail: {
    color: colors.mutedForeground,
    display: "block",
    fontSize: 13,
  },
});

const STATUS_KEYS: Record<string, string> = {
  [PAYMENT_STATUSES.PAYMENT_SUBMITTED]: "statusAwaiting",
  [PAYMENT_STATUSES.CONFIRMED]: "statusConfirmed",
  [PAYMENT_STATUSES.DISPUTED]: "statusDisputed",
};

export function PaymentHistory({
  payments,
  describe,
}: {
  payments: ReadonlyArray<PaymentEntry>;
  /** "Mateo to you", for the two people of a payment. */
  describe: (payment: PaymentEntry) => string;
}) {
  const t = useTranslations("settleUp");
  const { locale } = useLocale();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;

  return (
    <>
      <Button
        variant="ghost"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen(!open)}
        style={styles.toggle}
      >
        {t("history")}
        <Chevron size={16} aria-hidden="true" />
      </Button>
      {open && (
        <ul id={listId} {...stylex.props(styles.list)}>
          {payments.map((payment) => {
            const method = METHOD_KEYS[payment.method];
            const status = STATUS_KEYS[payment.status];
            return (
              <li key={payment.id} data-testid="history-row" {...stylex.props(styles.row)}>
                <div {...stylex.props(styles.head)}>
                  <span>{describe(payment)}</span>
                  <span {...stylex.props(text.figure)}>
                    {formatShellMoney(payment.amount, payment.currency)}
                  </span>
                </div>
                <span {...stylex.props(styles.detail)}>
                  {status ? t(status) : payment.status}
                  {" · "}
                  {method ? t(method) : payment.method}
                  {" · "}
                  <LocalDay iso={payment.createdAt} locale={locale} />
                </span>
                {payment.note ? (
                  <span {...stylex.props(styles.detail)}>“{payment.note}”</span>
                ) : null}
                {payment.disputeReason ? (
                  <span {...stylex.props(styles.detail)}>{payment.disputeReason}</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
