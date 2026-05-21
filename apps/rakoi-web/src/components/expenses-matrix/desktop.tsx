import { Link } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { Card, CardContent, Avatar, AvatarFallback } from "@rakoi/web-ui";
import type { ExpenseRow } from "@rakoi/api-contract";
import type { GroupMember } from "@rakoi/api-contract";
import { useTranslations } from "@rakoi/i18n";
import { formatDate } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import { getMemberColor } from "@/lib/member-color";
import type { UseExpensesMatrixResult } from "./use-expenses-matrix";
import { DerivationPanel } from "./parts/derivation-panel";
import { Legend } from "./parts/legend";
import { ViewingBar } from "./parts/viewing-panel";

const STICKY_LEFT = "sticky left-0 z-10 bg-surface";
const STICKY_RIGHT = "sticky right-0 z-10 bg-surface";
const STICKY_TOP = "sticky top-0 z-20 bg-surface-raised";
const STICKY_BOTTOM = "sticky bottom-0 z-20 bg-surface-raised";
const STICKY_CORNER_TL = "sticky top-0 left-0 z-30 bg-surface-raised";
const STICKY_CORNER_TR = "sticky top-0 right-0 z-30 bg-surface-raised";
const STICKY_CORNER_BL = "sticky bottom-0 left-0 z-30 bg-surface-raised";
const STICKY_CORNER_BR = "sticky bottom-0 right-0 z-30 bg-surface-raised";

export interface ExpensesMatrixDesktopProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
  matrix: UseExpensesMatrixResult;
}

function getSplitLabel(
  splitType: string,
  t: ReturnType<typeof useTranslations<"expenses">>,
): string {
  if (splitType === "even") return t("matrix.splitEven");
  if (splitType === "by_amount") return t("matrix.splitByAmount");
  if (splitType === "shared_extras") return t("matrix.splitSharedExtras");
  return splitType;
}

export function ExpensesMatrixDesktop({
  groupId,
  expenses,
  members,
  currentMemberId,
  currencyCode,
  matrix,
}: ExpensesMatrixDesktopProps) {
  const t = useTranslations("expenses");
  const tCommon = useTranslations("common");
  const {
    selectedMemberId,
    setSelectedMemberId,
    selected: sel,
    selectedColor: selColor,
    selectedStats: selStats,
    isYouSelected,
    memberShares,
    grandTotal,
  } = matrix;

  if (expenses.length === 0) {
    return (
      <div>
        <h2 className="font-display font-bold text-base text-fg mb-2">{t("matrix.title")}</h2>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">{t("matrix.noExpenses")}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const gridTemplate = `minmax(200px, 1fr) repeat(${members.length}, minmax(72px, 1fr)) minmax(80px, auto)`;

  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        {t("matrix.title")}
        <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
      </h2>

      <ViewingBar
        selected={sel}
        selectedColor={selColor}
        selectedStats={selStats}
        isYouSelected={isYouSelected}
        currencyCode={currencyCode}
      />

      {/* Matrix */}
      <Card className="overflow-hidden mb-3">
        <div className="overflow-auto max-h-[50vh] lg:max-h-[60vh]">
          <div className="grid text-xs" style={{ gridTemplateColumns: gridTemplate }}>
            <div
              className={`px-3 py-2.5 ${STICKY_CORNER_TL} border-r border-b border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px]`}
            >
              {t("matrix.expensePersonHeader")}
            </div>
            {members.map((m) => {
              const isYou = m.id === currentMemberId;
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberId(m.id)}
                  className={`${STICKY_TOP} flex flex-col items-center justify-center gap-1 py-2 border-b border-l border-border-subtle transition-colors`}
                  style={
                    isSelected
                      ? { backgroundImage: `linear-gradient(${color.hex}33, ${color.hex}33)` }
                      : undefined
                  }
                >
                  <Avatar size="sm">
                    <AvatarFallback
                      className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}
                    >
                      {m.displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className={`text-[10px] font-semibold ${color.tw.text}`}>
                    {isYou ? tCommon("you") : m.displayName}
                  </span>
                </button>
              );
            })}
            <div
              className={`px-2 py-2 ${STICKY_CORNER_TR} border-b border-l border-border-subtle font-mono text-[10px] text-gold-400 text-right uppercase tracking-wide`}
            >
              {t("matrix.total")}
            </div>

            {expenses.map((e) => (
              <ExpenseGridRow
                key={e.id}
                expense={e}
                members={members}
                selectedMemberId={selectedMemberId}
                groupId={groupId}
                getSplitLabel={(splitType) => getSplitLabel(splitType, t)}
              />
            ))}

            <div
              className={`px-3 py-2.5 ${STICKY_CORNER_BL} border-r font-mono uppercase tracking-wider text-fg-muted text-[10px]`}
            >
              {t("matrix.columnSum")}
            </div>
            {members.map((m) => {
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <div
                  key={m.id}
                  className={`${STICKY_BOTTOM} px-1 py-2 text-center border-l border-border-subtle font-mono tabular-nums text-xs font-bold ${color.tw.text} bg-surface-raised`}
                  style={
                    isSelected
                      ? { backgroundImage: `linear-gradient(${color.hex}33, ${color.hex}33)` }
                      : undefined
                  }
                >
                  {(memberShares[m.id]! / 100).toFixed(2)}
                </div>
              );
            })}
            <div
              className={`px-2 py-2 ${STICKY_CORNER_BR} border-l border-border-subtle font-mono tabular-nums text-sm font-bold text-gold-400 text-right`}
            >
              {(grandTotal / 100).toFixed(2)}
            </div>
          </div>
        </div>
      </Card>

      <DerivationPanel
        expenses={expenses}
        selected={sel}
        selectedColor={selColor}
        selectedStats={selStats}
        isYouSelected={isYouSelected}
        currencyCode={currencyCode}
      />

      <Legend variant="inline" />
    </div>
  );
}

function paidByMember(expense: ExpenseRow, memberId: string): number {
  return expense.paidBy
    .filter((p) => p.memberId === memberId)
    .reduce((sum, p) => sum + p.amount, 0);
}

function ExpenseGridRow({
  expense,
  members,
  selectedMemberId,
  groupId,
  getSplitLabel,
}: {
  expense: ExpenseRow;
  members: GroupMember[];
  selectedMemberId: string;
  groupId: string;
  getSplitLabel: (splitType: string) => string;
}) {
  const t = useTranslations("expenses");
  return (
    <>
      <div
        className={`${STICKY_LEFT} group/row flex items-center gap-2 px-3 py-2.5 border-r border-b border-border-subtle`}
      >
        <span className="text-base shrink-0">{expenseEmoji(expense.description)}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-fg truncate">{expense.description}</div>
          <div className="text-[10px] text-fg-muted font-mono">
            {formatDate(expense.createdAt)} · {getSplitLabel(expense.splitType)}
          </div>
        </div>
        <Link
          to="/groups/$groupId/expenses/$expenseId/edit"
          params={{ groupId, expenseId: expense.id }}
          aria-label={`Edit ${expense.description}`}
          data-testid="expense-edit-link"
          className="rounded-md p-1 text-fg-muted group-hover/row:text-accent hover:bg-surface-hover transition-colors inline-flex items-center justify-center"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      {members.map((m) => {
        const split = expense.splits.find((s) => s.memberId === m.id);
        const has = split && split.amount > 0;
        const skipped = split && split.amount === 0;
        const isSelectedColumn = m.id === selectedMemberId;
        const color = getMemberColor(m.id);
        const paid = paidByMember(expense, m.id);
        return (
          <div
            key={m.id}
            className="relative px-1 py-2 text-center border-b border-l border-border-subtle font-mono tabular-nums text-xs"
            style={{
              backgroundColor:
                paid > 0
                  ? `${color.hex}${isSelectedColumn ? "59" : "40"}`
                  : isSelectedColumn
                    ? `${color.hex}26`
                    : undefined,
            }}
          >
            <div className="flex flex-col items-center gap-0.5">
              {has && (
                <span className={isSelectedColumn || paid > 0 ? `${color.tw.text} font-bold` : ""}>
                  {(split!.amount / 100).toFixed(2)}
                </span>
              )}
              {skipped && <span className="text-fg-muted">—</span>}
              {!split && (
                <span className="text-fg-muted opacity-60 text-[10px] font-mono">n/a</span>
              )}
              {paid > 0 && (
                <span
                  className={`text-[8px] font-mono uppercase tracking-wider px-1 rounded ${color.tw.text}`}
                  style={{ backgroundColor: `${color.hex}26` }}
                >
                  {t("matrix.paidBy")}
                </span>
              )}
            </div>
          </div>
        );
      })}

      <div
        className={`px-2 py-2.5 ${STICKY_RIGHT} border-b border-l border-border-subtle font-mono tabular-nums text-xs text-gold-400 text-right bg-surface-muted/40`}
      >
        {(expense.amount / 100).toFixed(2)}
      </div>
    </>
  );
}
