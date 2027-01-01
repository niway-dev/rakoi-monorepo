import { useId, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { LedgerEntryRow, PendingBillCardRow } from "@rakoi/api-contract";
import { LEDGER_ENTRY_STATUS } from "@rakoi/domain/constants";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button } from "@rakoi/web-ui/v2";
import { orpc } from "@/lib/api-client";
import { formatDay } from "../add/days";
import { formStyles } from "../add/form-styles";
import { formatShellMoney } from "../shell/money";
import { ChangeAmountDialog } from "./change-amount-dialog";
import { keepFocus } from "./keep-focus";
import { billsOfMonth, comingUp, dueLine, entryName, monthName, oneStop } from "./month-model";
import type { WalletActions } from "./use-wallet-actions";

const styles = stylex.create({
  root: {
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
  },
  header: {
    alignItems: "center",
    display: "flex",
    gap: 12,
    justifyContent: "space-between",
    minHeight: 48,
  },
  title: {
    color: colors.foreground,
    fontSize: 20,
  },
  count: {
    color: colors.mutedForeground,
    margin: 0,
  },
  track: {
    backgroundColor: colors.secondary,
    borderRadius: 3,
    height: 6,
    overflow: "hidden",
  },
  bar: {
    backgroundColor: brand.cyan,
    height: "100%",
  },
  barWidth: (percent: number) => ({ width: `${percent}%` }),
  list: {
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
  item: {
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    paddingBlock: 8,
  },
  line: {
    alignItems: "center",
    display: "flex",
    gap: 12,
    minHeight: 44,
  },
  name: {
    flexGrow: 1,
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  openName: {
    display: "block",
    fontWeight: 600,
  },
  paidName: {
    display: "block",
    fontWeight: 500,
  },
  detail: {
    color: colors.mutedForeground,
    display: "block",
    fontSize: 14,
  },
  overdue: {
    color: colors.destructive,
  },
  check: {
    color: brand.textAccent,
    flexShrink: 0,
  },
  paidAmount: {
    color: colors.mutedForeground,
    fontVariantNumeric: "tabular-nums",
    fontWeight: 600,
    whiteSpace: "nowrap",
  },
  button: {
    flexShrink: 0,
    fontWeight: 600,
    height: 44,
  },
  links: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0 20px",
  },
  // The amount with its Undo under it, so a narrow column keeps the row whole.
  paidEnd: {
    alignItems: "flex-end",
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
  },
  paidUndo: {
    alignSelf: "flex-end",
    // The 44px target laps into the row's own padding.
    marginBlock: -8,
  },
  note: {
    color: colors.mutedForeground,
    margin: 0,
    paddingBlockStart: 12,
  },
});

export function BillsCard({
  pendingBills,
  entries,
  month,
  today,
  instantDay,
  actions,
}: {
  pendingBills: PendingBillCardRow[];
  entries: LedgerEntryRow[];
  month: string;
  today: string;
  instantDay: (iso: string) => string;
  actions: WalletActions;
}) {
  const t = useTranslations("walletMonth");
  const titleId = useId();
  const [changing, setChanging] = useState<PendingBillCardRow | null>(null);
  const { open, paid, total } = billsOfMonth({ pendingBills, recentEntries: entries });

  return (
    <section aria-labelledby={titleId} {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.header)}>
        <h2
          id={titleId}
          tabIndex={-1}
          data-focus-heading="bills"
          {...stylex.props(text.title, styles.title)}
        >
          {t("bills")}
        </h2>
        {total > 0 && (
          <p {...stylex.props(styles.count)}>
            {t("progress", { paid: String(paid.length), total: String(total) })}
          </p>
        )}
      </div>

      {total > 0 && (
        <div
          role="progressbar"
          aria-label={t("progressLabel")}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={paid.length}
          {...stylex.props(styles.track)}
        >
          <div {...stylex.props(styles.bar, styles.barWidth((paid.length / total) * 100))} />
        </div>
      )}

      {open.length === 0 && paid.length === 0 ? (
        <p {...stylex.props(styles.note)}>{t("noBills")}</p>
      ) : (
        <ul {...stylex.props(styles.list)}>
          {open.map((bill) => (
            <OpenBill
              key={bill.billEntryId}
              bill={bill}
              month={month}
              today={today}
              actions={actions}
              onChangeAmount={() => setChanging(bill)}
            />
          ))}
          {paid.map((entry) => (
            <PaidBill
              key={entry.id}
              entry={entry}
              month={month}
              today={today}
              instantDay={instantDay}
              actions={actions}
            />
          ))}
        </ul>
      )}

      {/* What comes next is only known from the month we are in. */}
      {month === today.slice(0, 7) && <ComingUp month={month} />}

      {changing && (
        <ChangeAmountDialog
          bill={changing}
          isSaving={actions.changeAmount.isPending}
          onSave={(change) =>
            actions.changeAmount.mutate(
              { id: changing.billEntryId, ...change },
              { onSuccess: () => setChanging(null) },
            )
          }
          onClose={() => setChanging(null)}
        />
      )}
    </section>
  );
}

function OpenBill({
  bill,
  month,
  today,
  actions,
  onChangeAmount,
}: {
  bill: PendingBillCardRow;
  month: string;
  today: string;
  actions: WalletActions;
  onChangeAmount: () => void;
}) {
  const t = useTranslations("walletMonth");
  const { locale } = useLocale();
  const nameId = useId();
  const { entryId } = bill;
  const skipped = bill.status === LEDGER_ENTRY_STATUS.SKIPPED;
  const due = dueLine(bill.dueDate, today);
  const overdue = due.state === "overdueOn" || due.state === "overdueYesterday";
  const busy = actions.pay.isPending || actions.skip.isPending;
  // This row's own entry is on its way: its amount is no longer open to change.
  const leaving = [actions.pay, actions.skip].some(
    (action) => action.isPending && action.variables?.id === entryId,
  );

  return (
    <li
      data-testid="pending-bill-row"
      data-focus-row={entryId ?? undefined}
      {...stylex.props(styles.item)}
    >
      <div {...stylex.props(styles.line)}>
        <span {...stylex.props(styles.name)}>
          <span id={nameId} {...stylex.props(styles.openName)}>
            {t("billTitle", {
              name: bill.name,
              amount: formatShellMoney(bill.amount, bill.currency),
            })}
          </span>
          {skipped ? (
            <span {...stylex.props(styles.detail)}>
              {t("skippedIn", { month: monthName(month, locale) })}
            </span>
          ) : (
            <span {...stylex.props(styles.detail, overdue && styles.overdue)}>
              {t(due.state, { date: formatDay(due.day, locale, today) })}
            </span>
          )}
        </span>
        {skipped ? (
          <Button
            variant="outline"
            style={styles.button}
            aria-label={t("undoFor", { what: bill.name })}
            disabled={!entryId || actions.unskip.isPending}
            onClick={() =>
              entryId &&
              actions.unskip.mutate({ id: entryId }, { onSettled: keepFocus("bills", entryId) })
            }
          >
            {t("undo")}
          </Button>
        ) : (
          <Button
            variant="default"
            style={styles.button}
            data-testid="pending-mark-paid"
            aria-describedby={nameId}
            disabled={!entryId || busy}
            // The amount and the note go along: a change made for this month
            // lives on the bill, not on the entry being confirmed.
            onClick={() =>
              entryId &&
              actions.pay.mutate(
                {
                  id: entryId,
                  amount: bill.amount,
                  ...(bill.note && { note: bill.note }),
                },
                { onSettled: keepFocus("bills", entryId) },
              )
            }
          >
            {t("iPaid")}
          </Button>
        )}
      </div>
      {!skipped && (
        <div {...stylex.props(styles.links)}>
          <Button
            variant="link"
            style={formStyles.textButton}
            aria-describedby={nameId}
            disabled={leaving}
            onClick={onChangeAmount}
          >
            {t("changeAmount")}
          </Button>
          <Button
            variant="link"
            style={formStyles.textButton}
            data-testid="pending-skip"
            aria-describedby={nameId}
            disabled={!entryId || busy}
            onClick={() =>
              entryId &&
              actions.skip.mutate({ id: entryId }, { onSettled: keepFocus("bills", entryId) })
            }
          >
            {t("skip")}
          </Button>
        </div>
      )}
    </li>
  );
}

function PaidBill({
  entry,
  month,
  today,
  instantDay,
  actions,
}: {
  entry: LedgerEntryRow;
  month: string;
  today: string;
  instantDay: (iso: string) => string;
  actions: WalletActions;
}) {
  const t = useTranslations("walletMonth");
  const { locale } = useLocale();
  const name = entryName(entry, month);
  const day = instantDay(entry.confirmedAt ?? entry.date);

  return (
    <li data-focus-row={entry.id} {...stylex.props(styles.item)}>
      <div {...stylex.props(styles.line)}>
        <Check size={18} aria-hidden="true" {...stylex.props(styles.check)} />
        <span {...stylex.props(styles.name)}>
          <span {...stylex.props(styles.paidName)}>{name}</span>
          <span {...stylex.props(styles.detail)}>
            {day === today ? t("paidToday") : t("paidOn", { date: formatDay(day, locale, today) })}
          </span>
        </span>
        <span {...stylex.props(styles.paidEnd)}>
          <span {...stylex.props(styles.paidAmount)}>
            {formatShellMoney(entry.amount, entry.currency)}
          </span>
          <Button
            variant="link"
            style={[formStyles.textButton, styles.paidUndo]}
            aria-label={t("undoFor", { what: name })}
            disabled={actions.unpay.isPending}
            onClick={() =>
              actions.unpay.mutate({ id: entry.id }, { onSettled: keepFocus("bills", entry.id) })
            }
          >
            {t("undo")}
          </Button>
        </span>
      </div>
    </li>
  );
}

function ComingUp({ month }: { month: string }) {
  const t = useTranslations("walletMonth");
  const { locale } = useLocale();
  const bills = useQuery(orpc.wallet.listBills.queryOptions({ input: {} }));
  const [first, second] = comingUp(bills.data?.data ?? [], month).map((bill) =>
    t("comingItem", {
      name: bill.name,
      date: formatDay(bill.day, locale, null),
    }),
  );
  if (!first) return null;

  return (
    <p {...stylex.props(styles.note)}>
      {oneStop(second ? t("comingTwo", { first, second }) : t("comingOne", { first }))}
    </p>
  );
}
