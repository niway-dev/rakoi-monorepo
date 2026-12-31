import type { MouseEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { Link, useNavigate } from "@tanstack/react-router";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { ExpenseRow } from "@rakoi/api-contract";
import { SPLIT_TYPES } from "@rakoi/domain/constants";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableFooter,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
} from "../primitives/data-table";
import { visuallyHidden } from "../primitives/visually-hidden";
import { formatShellMoney, splitShellMoney } from "../shell/money";
import type { ExpenseMatrix, MatrixRow } from "./expense-matrix";

const styles = stylex.create({
  concept: {
    color: colors.foreground,
    display: "block",
    fontWeight: 500,
    outlineColor: colors.ring,
    outlineOffset: 2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    textDecorationLine: "none",
    // Long descriptions wrap instead of pushing the figures out of sight.
    whiteSpace: "normal",
    minWidth: 120,
  },
  note: {
    color: colors.mutedForeground,
    display: "block",
    fontSize: 14,
    fontWeight: 400,
  },
  quiet: {
    color: colors.mutedForeground,
  },
  strong: {
    fontWeight: 600,
  },
  paid: {
    color: brand.textAccent,
    display: "block",
    fontSize: 13,
    fontWeight: 600,
  },
});

/** A row opens its expense; the link inside it serves the keyboard. */
function useOpenExpense(groupId: string) {
  const navigate = useNavigate();
  return (expenseId: string) => (event: MouseEvent<HTMLTableRowElement>) => {
    if ((event.target as HTMLElement).closest("a")) return;
    void navigate({
      to: "/groups/$groupId/expenses/$expenseId/edit",
      params: { groupId, expenseId },
    });
  };
}

function ExpenseLink({ groupId, expense }: { groupId: string; expense: ExpenseRow }) {
  return (
    <Link
      to="/groups/$groupId/expenses/$expenseId/edit"
      params={{ groupId, expenseId: expense.id }}
      data-testid="expense-edit-link"
      {...stylex.props(styles.concept)}
    >
      {expense.description}
    </Link>
  );
}

export function MyShareTable({
  groupId,
  rows,
  currentMemberId,
  names,
}: {
  groupId: string;
  rows: ReadonlyArray<MatrixRow>;
  currentMemberId: string;
  names: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("groupScreen");
  const tCommon = useTranslations("common");
  const { locale } = useLocale();
  const openExpense = useOpenExpense(groupId);
  const date = new Intl.DateTimeFormat(locale === "es" ? "es-PE" : locale, {
    day: "numeric",
    month: "short",
  });
  const list = new Intl.ListFormat(locale);

  return (
    <DataTable label={t("expenses")}>
      <DataTableHeader>
        <DataTableRow>
          <DataTableHeadCell>{t("concept")}</DataTableHeadCell>
          <DataTableHeadCell>{t("paidBy")}</DataTableHeadCell>
          <DataTableHeadCell numeric>{t("total")}</DataTableHeadCell>
          <DataTableHeadCell numeric>{t("yourShare")}</DataTableHeadCell>
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {rows.map(({ expense, currency }) => {
          const payers = expense.paidBy.map((payer) =>
            payer.memberId === currentMemberId
              ? tCommon("you")
              : (names.get(payer.memberId) ?? payer.displayName),
          );
          const share = expense.splits.reduce(
            (sum, split) => (split.memberId === currentMemberId ? sum + split.amount : sum),
            0,
          );
          const note = [
            date.format(new Date(expense.createdAt)),
            expense.splitType === SPLIT_TYPES.EXTRAS ? t("withExtras") : null,
          ]
            .filter(Boolean)
            .join(", ");

          return (
            <DataTableRow key={expense.id} onClick={openExpense(expense.id)}>
              <DataTableCell header>
                <ExpenseLink groupId={groupId} expense={expense} />
                <span {...stylex.props(styles.note)}>{note}</span>
              </DataTableCell>
              <DataTableCell>
                <span {...stylex.props(styles.quiet)}>{list.format(payers)}</span>
              </DataTableCell>
              <DataTableCell numeric>
                <span {...stylex.props(styles.strong)}>
                  {formatShellMoney(expense.amount, currency)}
                </span>
              </DataTableCell>
              <DataTableCell numeric>
                <span {...stylex.props(styles.strong)}>{formatShellMoney(share, currency)}</span>
              </DataTableCell>
            </DataTableRow>
          );
        })}
      </DataTableBody>
    </DataTable>
  );
}

export function ByPersonTable({
  groupId,
  matrix: { columns, rows, totals },
  names,
}: {
  groupId: string;
  matrix: ExpenseMatrix;
  names: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("groupScreen");
  const tCommon = useTranslations("common");
  const openExpense = useOpenExpense(groupId);
  // With one currency the figures stand alone, as on the board.
  const mixed = totals.length > 1;
  const figure = (amountMinor: number, currency: string) =>
    splitShellMoney(amountMinor, currency).amount;

  return (
    <DataTable label={t("expenses")} minWidth={80 + (columns.length + 1) * 84}>
      <DataTableHeader>
        <DataTableRow>
          <DataTableHeadCell>{t("concept")}</DataTableHeadCell>
          {columns.map((column) => (
            <DataTableHeadCell key={column.memberId} numeric>
              {column.isCurrentUser ? tCommon("you") : names.get(column.memberId)}
            </DataTableHeadCell>
          ))}
          <DataTableHeadCell numeric>{t("total")}</DataTableHeadCell>
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {rows.map(({ expense, currency, cells }) => (
          <DataTableRow key={expense.id} onClick={openExpense(expense.id)}>
            <DataTableCell header>
              <ExpenseLink groupId={groupId} expense={expense} />
            </DataTableCell>
            {cells.map((cell, index) => (
              <DataTableCell key={columns[index]!.memberId} numeric>
                {cell.share === null ? (
                  <>
                    <span aria-hidden="true" {...stylex.props(styles.quiet)}>
                      —
                    </span>
                    <span {...stylex.props(visuallyHidden.root)}>{t("notInSplit")}</span>
                  </>
                ) : mixed ? (
                  formatShellMoney(cell.share, currency)
                ) : (
                  figure(cell.share, currency)
                )}
                {cell.paid && <span {...stylex.props(styles.paid)}>{t("paid")}</span>}
              </DataTableCell>
            ))}
            <DataTableCell numeric>
              <span {...stylex.props(styles.strong)}>
                {mixed
                  ? formatShellMoney(expense.amount, currency)
                  : figure(expense.amount, currency)}
              </span>
            </DataTableCell>
          </DataTableRow>
        ))}
      </DataTableBody>
      <DataTableFooter>
        {totals.map((entry) => (
          <DataTableRow key={entry.currency}>
            <DataTableCell header footer>
              {mixed ? t("theirShareIn", { currency: entry.currency }) : t("theirShare")}
            </DataTableCell>
            {entry.shares.map((share, index) => (
              <DataTableCell key={columns[index]!.memberId} numeric footer>
                {figure(share, entry.currency)}
              </DataTableCell>
            ))}
            <DataTableCell numeric footer>
              {figure(entry.total, entry.currency)}
            </DataTableCell>
          </DataTableRow>
        ))}
      </DataTableFooter>
    </DataTable>
  );
}
