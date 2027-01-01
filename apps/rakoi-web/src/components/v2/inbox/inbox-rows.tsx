import { useId, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { isValidCurrency, type Currency } from "@rakoi/domain/constants";
import { useLocale, useTranslations } from "@rakoi/i18n";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, radius } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button, toast } from "@rakoi/web-ui";
import { captureException } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { formatDay } from "../add/days";
import { errorKey } from "../group/settle-up/error-key";
import { METHOD_KEYS } from "../group/settle-up/method-labels";
import { useConfirmPayment } from "../group/settle-up/use-confirm-payment";
import { PersonRow } from "../primitives/person-row";
import { useAnswerFriendRequest } from "../shell/friends-panel";
import { formatShellMoney } from "../shell/money";
import { keepFocus, type FocusSection } from "../wallet/keep-focus";
import { dueLine } from "../wallet/month-model";
import { useWalletActions } from "../wallet/use-wallet-actions";
import type { BillItem, DebtItem, PaymentItem, RequestItem } from "./inbox-model";

const WIDE = "@media (min-width: 600px)";

const styles = stylex.create({
  item: {
    listStyle: "none",
  },
  // Two buttons stack on a phone, so the words beside them keep their room.
  actions: {
    alignItems: "center",
    display: "flex",
    flexDirection: { default: "column", [WIDE]: "row" },
    flexShrink: 0,
    gap: 4,
  },
  button: {
    flexShrink: 0,
    height: 44,
  },
  iconButton: {
    height: 44,
    width: 44,
  },
  link: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.button,
    color: colors.primaryForeground,
    display: "inline-flex",
    flexShrink: 0,
    fontSize: 14,
    fontWeight: 600,
    height: 44,
    paddingInline: 16,
    textDecoration: "none",
    outlineColor: colors.ring,
    outlineOffset: 2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
  },
  done: {
    color: colors.mutedForeground,
  },
  doneLabel: {
    color: brand.wink,
    fontSize: 14,
    fontWeight: 600,
  },
});

type RowProps = {
  rowKey: string;
  testId?: string;
  avatarName: string;
  name: ReactNode;
  secondary?: ReactNode;
  children?: ReactNode;
};

function Row({ rowKey, testId = "inbox-row", avatarName, name, secondary, children }: RowProps) {
  return (
    <li data-testid={testId} data-focus-row={rowKey} {...stylex.props(styles.item)}>
      <PersonRow
        keepDivider
        avatarName={avatarName}
        name={name}
        secondary={secondary}
        action={<div {...stylex.props(styles.actions)}>{children}</div>}
      />
    </li>
  );
}

export function PaymentRow({ item, onDispute }: { item: PaymentItem; onDispute: () => void }) {
  const t = useTranslations("inbox");
  const tSettle = useTranslations("settleUp");
  const { payment } = item;
  // With two payments waiting, each button has to say which one it answers.
  const nameId = useId();
  const confirm = useConfirmPayment(item.groupId, payment.id);
  const method = METHOD_KEYS[payment.method];
  const via = t("via", {
    group: item.groupName,
    method: method ? tSettle(method) : payment.method,
  });

  return (
    <Row
      rowKey={item.key}
      testId="pending-payment"
      avatarName={item.fullName}
      name={
        <span id={nameId}>
          {tSettle("says", {
            name: item.name,
            amount: formatShellMoney(payment.amount, payment.currency),
          })}
        </span>
      }
      secondary={payment.note ? `${via} · “${payment.note}”` : via}
    >
      <Button
        style={styles.button}
        aria-describedby={nameId}
        disabled={confirm.isPending}
        onClick={() => {
          const settle = keepFocus("now", item.key);
          void confirm
            .mutateAsync()
            .catch(() => {})
            .finally(settle);
        }}
      >
        {tSettle("yes")}
      </Button>
      <Button
        variant="ghost"
        style={styles.button}
        aria-describedby={nameId}
        disabled={confirm.isPending}
        onClick={onDispute}
      >
        {tSettle("dispute")}
      </Button>
    </Row>
  );
}

/** Where a bill marked as paid here has got to. */
export type BillState = "paying" | "paid" | "undoing";

const DAY_MS = 86_400_000;

function useDueText(dueDate: string, today: string) {
  const t = useTranslations("inbox");
  const { locale } = useLocale();
  const { state, day } = dueLine(dueDate, today);

  switch (state) {
    case "dueToday":
      return t("dueToday");
    case "dueTomorrow":
      return t("dueTomorrow");
    case "overdueYesterday":
      return t("overdueYesterday");
    case "overdueOn":
      return t("overdueOn", { date: formatDay(day, locale, today) });
    case "dueOn":
      return t("dueInDays", { n: String((Date.parse(day) - Date.parse(today)) / DAY_MS) });
  }
}

export function BillRow({
  item,
  section,
  today,
  state,
  onState,
}: {
  item: BillItem;
  section: FocusSection;
  today: string;
  state: BillState | undefined;
  /** `undefined` forgets it: the wallet has the say again. */
  onState: (state: BillState | undefined) => void;
}) {
  const t = useTranslations("inbox");
  const tWallet = useTranslations("walletMonth");
  const nameId = useId();
  const due = useDueText(item.dueDate, today);
  const { pay, unpay } = useWalletActions();
  const { entryId } = item;
  const done = state === "paid" || state === "undoing";

  // Promises, not per-call callbacks: the row may be folded away by then.
  const markPaid = (id: string) => {
    const settle = keepFocus(section, item.key);
    onState("paying");
    void pay
      // The amount and the note go along: a change made for this month lives on
      // the bill, not on the entry being confirmed.
      .mutateAsync({ id, amount: item.amountMinor, ...(item.note && { note: item.note }) })
      .then(
        () => onState("paid"),
        () => onState(undefined),
      )
      .finally(settle);
  };
  const undo = (id: string) => {
    const settle = keepFocus(section, item.key);
    onState("undoing");
    void unpay
      .mutateAsync({ id })
      .then(
        () => onState(undefined),
        () => onState("paid"),
      )
      .finally(settle);
  };

  return (
    <Row
      rowKey={item.key}
      avatarName={item.name}
      name={
        <span id={nameId} {...stylex.props(done && styles.done)}>
          {tWallet("billTitle", {
            name: item.name,
            amount: formatShellMoney(item.amountMinor, item.currency),
          })}
        </span>
      }
      secondary={t("billSource", { due })}
    >
      {done ? (
        <>
          <span {...stylex.props(styles.doneLabel)}>{t("done")}</span>
          <Button
            variant="ghost"
            style={styles.button}
            aria-label={tWallet("undoFor", { what: item.name })}
            disabled={state === "undoing"}
            onClick={() => entryId && undo(entryId)}
          >
            {tWallet("undo")}
          </Button>
        </>
      ) : item.canPay ? (
        <Button
          style={styles.button}
          aria-describedby={nameId}
          disabled={!entryId || state === "paying"}
          onClick={() => entryId && markPaid(entryId)}
        >
          {tWallet("iPaid")}
        </Button>
      ) : (
        <Link
          to="/wallet"
          search={{ tab: "recurring" }}
          aria-label={t("seeBillFor", { name: item.name })}
          {...stylex.props(styles.link)}
        >
          {t("seeBill")}
        </Link>
      )}
    </Row>
  );
}

export function RequestRow({ item }: { item: RequestItem }) {
  const t = useTranslations("inbox");
  const tFriends = useTranslations("friends");
  const { accept, reject } = useAnswerFriendRequest();
  // A requester may have no name, and then possibly no email either.
  const who = item.name ?? item.email;
  const busy = accept.isPending || reject.isPending;

  const answer = (send: (friendshipId: string) => Promise<unknown>) => {
    const settle = keepFocus("now", item.key);
    void send(item.friendshipId)
      .catch(() => {})
      .finally(settle);
  };

  return (
    <Row
      rowKey={item.key}
      avatarName={who ?? ""}
      name={who ? t("friendRequest", { name: who }) : t("unnamedRequest")}
      secondary={item.name ? item.email : undefined}
    >
      <Button
        style={styles.button}
        aria-label={who ? t("acceptFor", { name: who }) : undefined}
        disabled={busy}
        onClick={() => answer(accept.mutateAsync)}
      >
        {tFriends("accept")}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        style={styles.iconButton}
        aria-label={who ? t("rejectFor", { name: who }) : tFriends("reject")}
        title={tFriends("reject")}
        disabled={busy}
        onClick={() => answer(reject.mutateAsync)}
      >
        <X size={18} aria-hidden="true" />
      </Button>
    </Row>
  );
}

export function DebtRow({ item, onRecord }: { item: DebtItem; onRecord: () => void }) {
  const t = useTranslations("inbox");
  const tSettle = useTranslations("settleUp");
  const { debt, name } = item;
  const owe = item.direction === "owe";
  // What I am owed and has not been reported as paid; what I owe is all of it.
  const open = owe ? debt.amountMinor : debt.amountMinor - debt.pendingMinor;
  const amount = formatShellMoney(open, debt.currency);
  const waiting =
    owe && debt.pendingMinor > 0
      ? tSettle(item.offline ? "waitingNoAccount" : "waiting", {
          name,
          amount: formatShellMoney(debt.pendingMinor, debt.currency),
        })
      : null;

  return (
    <Row
      rowKey={item.key}
      testId="debt-row"
      avatarName={item.fullName}
      name={owe ? t("oweTo", { name, amount }) : t("owesYou", { name, amount })}
      secondary={waiting ? `${item.groupName} · ${waiting}` : item.groupName}
    >
      {!owe ? (
        <Reminder item={item} amountMinor={open} />
      ) : debt.recordableMinor > 0 ? (
        <Button
          data-testid="settle-trigger"
          style={styles.button}
          // Starts with the visible words, so voice control finds it.
          aria-label={tSettle("recordLabel", { debt: tSettle("youTo", { name }), amount })}
          onClick={onRecord}
        >
          {t("record")}
        </Button>
      ) : null}
    </Row>
  );
}

/** In the app when they have an account, on WhatsApp when they do not. */
function Reminder({ item, amountMinor }: { item: DebtItem; amountMinor: number }) {
  const t = useTranslations("inbox");
  const tSettle = useTranslations("settleUp");
  const { groupId, name, debt } = item;

  const remind = useMutation({
    mutationFn: async (currency: Currency) => {
      const result = await api.payments.sendReminder({
        groupId,
        debtorMemberId: debt.fromId,
        amount: amountMinor,
        currency,
      });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => toast.success(tSettle("reminderSent")),
    onError: (error: Error) => {
      captureException(error, { source: "send_reminder", groupId });
      toast.error(tSettle(errorKey(error, "reminderFailed")));
    },
  });

  const openWhatsApp = () => {
    const message = tSettle("whatsappText", {
      name,
      amount: formatShellMoney(amountMinor, debt.currency),
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener");
  };

  if (remind.isSuccess) {
    return (
      <Button variant="ghost" style={styles.button} disabled>
        {t("reminderSent")}
      </Button>
    );
  }

  return (
    <Button
      style={styles.button}
      aria-label={t(item.offline ? "remindWhatsappFor" : "remindFor", { name })}
      disabled={remind.isPending || !isValidCurrency(debt.currency)}
      onClick={() => {
        if (item.offline) openWhatsApp();
        else if (isValidCurrency(debt.currency)) remind.mutate(debt.currency);
      }}
    >
      {t("remind")}
    </Button>
  );
}
