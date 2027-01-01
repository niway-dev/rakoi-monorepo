import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { Ellipsis } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { LedgerEntryRow } from "@rakoi/api-contract";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_ENTRY_TYPE,
  LEDGER_SYNC_STATUS,
  type LedgerCategory,
} from "@rakoi/domain/constants";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@rakoi/web-ui/v2";
import { dayBefore, formatDay } from "../add/days";
import { CATEGORY_KEYS } from "../add/keys";
import { useAddSheet } from "../add/use-add-sheet";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
} from "../primitives/data-table";
import { SectionHeader } from "../primitives/section-header";
import { SegmentedControl, SegmentedPanel } from "../primitives/segmented-control";
import { formatShellMoney } from "../shell/money";
import { DeleteEntryDialog } from "./delete-entry-dialog";
import { keepFocus } from "./keep-focus";
import { entryName, movementsOf, type MovementFilter } from "./month-model";
import type { WalletActions } from "./use-wallet-actions";

const NARROW = "@media (max-width: 560px)";

const styles = stylex.create({
  concept: {
    minWidth: 96,
    overflowWrap: "anywhere",
    whiteSpace: "normal",
  },
  trigger: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderStyle: "none",
    color: "inherit",
    cursor: "pointer",
    display: "inline-flex",
    fontFamily: typography.fontSans,
    fontSize: "inherit",
    fontWeight: "inherit",
    gap: 8,
    lineHeight: "inherit",
    // A 44px target that gives its extra height back to the row. Padding, so a
    // name on several lines stays clear of the line under it.
    marginBlock: -12,
    minHeight: 44,
    paddingBlock: 12,
    paddingInline: 0,
    textAlign: "left",
  },
  more: {
    color: colors.mutedForeground,
    flexShrink: 0,
  },
  // The date and type columns, said under the concept where there is no room
  // for them. Drawn from an attribute, so the row does not say it twice.
  detail: {
    "::after": {
      color: colors.mutedForeground,
      content: { default: "none", [NARROW]: "attr(data-detail)" },
      display: "block",
      fontSize: 13,
      fontWeight: 400,
    },
  },
  stale: {
    color: colors.mutedForeground,
    display: "block",
    fontSize: 13,
    fontWeight: 400,
  },
  muted: {
    color: colors.mutedForeground,
  },
  amount: {
    fontWeight: 600,
  },
  income: {
    color: brand.textAccent,
  },
  empty: {
    color: colors.mutedForeground,
    margin: 0,
    paddingBlock: 16,
  },
  menuItem: {
    minHeight: 44,
  },
});

const EMPTY_KEYS = { all: "emptyAll", in: "emptyIn", out: "emptyOut" } as const;

export function Movements({
  entries,
  filter,
  onFilterChange,
  month,
  today,
  instantDay,
  actions,
  onIgnore,
}: {
  entries: LedgerEntryRow[];
  filter: MovementFilter;
  onFilterChange: (filter: MovementFilter) => void;
  month: string;
  today: string;
  instantDay: (iso: string) => string;
  actions: WalletActions;
  /** Stops pointing out that a group share fell behind, for now. */
  onIgnore: (id: string) => void;
}) {
  const t = useTranslations("walletMonth");
  const [deleting, setDeleting] = useState<{ id: string; what: string } | null>(null);
  const movements = movementsOf(entries, filter, instantDay);

  return (
    <SegmentedControl
      label={t("filterLabel")}
      value={filter}
      onValueChange={onFilterChange}
      options={[
        { value: "all", label: t("filterAll"), testId: "filter-all" },
        { value: "in", label: t("filterIn"), testId: "filter-income" },
        { value: "out", label: t("filterOut"), testId: "filter-expense" },
      ]}
      renderList={(list) => (
        <SectionHeader title={t("movements")} action={list} focusKey="movements" />
      )}
    >
      <SegmentedPanel value={filter}>
        {movements.length === 0 ? (
          <p {...stylex.props(styles.empty)}>{t(EMPTY_KEYS[filter])}</p>
        ) : (
          <DataTable label={t("movements")} minWidth={0}>
            <DataTableHeader>
              <DataTableRow>
                <DataTableHeadCell>{t("colConcept")}</DataTableHeadCell>
                <DataTableHeadCell wideOnly>{t("colDate")}</DataTableHeadCell>
                <DataTableHeadCell wideOnly>{t("colType")}</DataTableHeadCell>
                <DataTableHeadCell numeric>{t("colAmount")}</DataTableHeadCell>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {movements.map(({ entry, day }) => (
                <MovementRow
                  key={entry.id}
                  entry={entry}
                  day={day}
                  today={today}
                  month={month}
                  actions={actions}
                  onIgnore={onIgnore}
                  onDelete={setDeleting}
                />
              ))}
            </DataTableBody>
          </DataTable>
        )}
      </SegmentedPanel>
      {deleting && (
        <DeleteEntryDialog
          what={deleting.what}
          isDeleting={actions.remove.isPending}
          onDelete={() => {
            const refocus = keepFocus("movements");
            actions.remove.mutate(
              { id: deleting.id },
              {
                onSuccess: () => {
                  setDeleting(null);
                  refocus();
                },
              },
            );
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </SegmentedControl>
  );
}

function MovementRow({
  entry,
  day,
  today,
  month,
  actions,
  onIgnore,
  onDelete,
}: {
  entry: LedgerEntryRow;
  day: string;
  today: string;
  month: string;
  actions: WalletActions;
  onIgnore: (id: string) => void;
  onDelete: (target: { id: string; what: string }) => void;
}) {
  const t = useTranslations("walletMonth");
  const tWallet = useTranslations("wallet");
  const { locale } = useLocale();
  const addSheet = useAddSheet();

  const name = entryName(entry, month);
  const income = entry.type === LEDGER_ENTRY_TYPE.INCOME;
  const manual = entry.source === LEDGER_ENTRY_SOURCE.MANUAL;
  const bill = entry.source === LEDGER_ENTRY_SOURCE.RECURRING_BILL;
  const stale =
    entry.source === LEDGER_ENTRY_SOURCE.GROUP_EXPENSE &&
    entry.syncStatus === LEDGER_SYNC_STATUS.OUT_OF_SYNC;

  const date =
    day === today
      ? t("today")
      : day === dayBefore(today)
        ? t("yesterday")
        : formatDay(day, locale, today);
  // A recurring entry is a bill when money goes out, and recurring income when it comes in.
  const takeBack = income ? actions.unreceive : actions.unpay;
  const type = bill
    ? t(income ? "typeIncome" : "typeBill")
    : entry.source === LEDGER_ENTRY_SOURCE.GROUP_EXPENSE
      ? t("typeGroup")
      : tWallet(
          CATEGORY_KEYS[entry.category as LedgerCategory] ??
            (income ? "categories.incomeOther" : "categories.expenseOther"),
        );

  return (
    <DataTableRow testId="entry-row">
      <DataTableCell header>
        <div data-detail={`${date} · ${type}`} {...stylex.props(styles.concept, styles.detail)}>
          {manual || bill || stale ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    aria-label={t("optionsFor", { what: name })}
                    {...stylex.props(styles.trigger)}
                  />
                }
              >
                {name}
                <Ellipsis size={16} aria-hidden="true" {...stylex.props(styles.more)} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {manual && (
                  <>
                    <DropdownMenuItem
                      style={styles.menuItem}
                      data-testid="entry-edit"
                      onClick={() => addSheet.edit(entry.id)}
                    >
                      {t("edit")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      style={styles.menuItem}
                      data-testid="entry-delete"
                      onClick={() => onDelete({ id: entry.id, what: name })}
                    >
                      {t("delete")}
                    </DropdownMenuItem>
                  </>
                )}
                {bill && (
                  <DropdownMenuItem
                    style={styles.menuItem}
                    disabled={takeBack.isPending}
                    onClick={() =>
                      takeBack.mutate({ id: entry.id }, { onSettled: keepFocus("movements") })
                    }
                  >
                    {t(income ? "markNotReceived" : "undoPayment")}
                  </DropdownMenuItem>
                )}
                {stale && (
                  <>
                    <DropdownMenuItem
                      style={styles.menuItem}
                      disabled={actions.sync.isPending}
                      onClick={() =>
                        actions.sync.mutate({ id: entry.id }, { onSettled: keepFocus("movements") })
                      }
                    >
                      {t("updateFromGroup")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      style={styles.menuItem}
                      onClick={() => {
                        const refocus = keepFocus("movements");
                        onIgnore(entry.id);
                        refocus();
                      }}
                    >
                      {t("hideForNow")}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            name
          )}
          {stale && <span {...stylex.props(styles.stale)}>{t("outOfDate")}</span>}
        </div>
      </DataTableCell>
      <DataTableCell wideOnly>
        <span {...stylex.props(styles.muted)}>{date}</span>
      </DataTableCell>
      <DataTableCell wideOnly>
        <span {...stylex.props(styles.muted)}>{type}</span>
      </DataTableCell>
      <DataTableCell numeric>
        <span {...stylex.props(styles.amount, income && styles.income)}>
          {`${income ? "+" : "−"}\u00a0${formatShellMoney(entry.amount, entry.currency)}`}
        </span>
      </DataTableCell>
    </DataTableRow>
  );
}
