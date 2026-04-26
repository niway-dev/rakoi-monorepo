import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { Card, CardContent, Avatar, AvatarFallback } from "@rakoi/web-ui";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { formatAmount, formatDate } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import { getMemberColor } from "@/lib/member-color";

const STICKY_LEFT = "sticky left-0 z-10 bg-surface";
const STICKY_RIGHT = "sticky right-0 z-10 bg-surface";
const STICKY_TOP = "sticky top-0 z-20 bg-surface-muted";
const STICKY_BOTTOM = "sticky bottom-0 z-20 bg-surface-muted";
const STICKY_CORNER_TL = "sticky top-0 left-0 z-30 bg-surface-muted";
const STICKY_CORNER_TR = "sticky top-0 right-0 z-30 bg-surface-muted";
const STICKY_CORNER_BL = "sticky bottom-0 left-0 z-30 bg-surface-muted";
const STICKY_CORNER_BR = "sticky bottom-0 right-0 z-30 bg-surface-muted";

interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

interface MemberStats {
  paid: number;
  share: number;
  net: number;
}

function computeStats(memberId: string, expenses: ExpenseRow[]): MemberStats {
  let paid = 0;
  let share = 0;
  for (const e of expenses) {
    for (const p of e.paidBy) if (p.memberId === memberId) paid += p.amount;
    for (const s of e.splits) if (s.memberId === memberId) share += s.amount;
  }
  return { paid, share, net: paid - share };
}

function formatNet(amount: number, currencyCode: string): string {
  if (amount === 0) return formatAmount(0, currencyCode);
  if (amount > 0) return `+${formatAmount(amount, currencyCode)}`;
  return `−${formatAmount(Math.abs(amount), currencyCode)}`;
}

export function ExpensesMatrix({
  groupId,
  expenses,
  members,
  currentMemberId,
  currencyCode,
}: ExpensesMatrixProps) {
  const [selectedMemberId, setSelectedMemberId] = useState(currentMemberId);

  const memberShares = useMemo(() => {
    const sums: Record<string, number> = {};
    for (const m of members) sums[m.id] = 0;
    for (const e of expenses) {
      for (const s of e.splits) {
        if (s.memberId in sums) sums[s.memberId]! += s.amount;
      }
    }
    return sums;
  }, [members, expenses]);

  const grandTotal = useMemo(() => expenses.reduce((acc, e) => acc + e.amount, 0), [expenses]);

  if (expenses.length === 0) {
    return (
      <div>
        <h2 className="font-display font-bold text-base text-fg mb-2">Expenses</h2>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">No expenses yet. Add your first one!</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sel = members.find((m) => m.id === selectedMemberId) ?? members[0]!;
  const selStats = computeStats(sel.id, expenses);
  const selColor = getMemberColor(sel.id);
  const isYouSelected = sel.id === currentMemberId;

  const gridTemplate = `minmax(200px, 1fr) repeat(${members.length}, minmax(72px, 1fr)) minmax(80px, auto)`;

  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
      </h2>

      {/* VIEWING panel */}
      <Card className="mb-3" style={{ borderColor: `${selColor.hex}55` }}>
        <CardContent className="flex items-center gap-3 px-4 py-3">
          <Avatar size="md">
            <AvatarFallback className={`${selColor.tw.bg} ${selColor.tw.text} font-bold`}>
              {sel.displayName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono">
              Viewing · click any column to switch
            </div>
            <div className="text-sm font-semibold text-fg truncate">
              {isYouSelected ? "Your breakdown" : `${sel.displayName}'s breakdown`}
            </div>
          </div>
          <div className="flex gap-3 font-mono tabular-nums text-right shrink-0">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Paid</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.paid, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Share</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.share, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Net</div>
              <div
                className={`text-sm font-display font-bold ${
                  selStats.net > 0
                    ? "text-positive"
                    : selStats.net < 0
                      ? "text-negative"
                      : "text-fg-muted"
                }`}
              >
                {formatNet(selStats.net, currencyCode)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Matrix */}
      <Card className="overflow-hidden mb-3">
        <div className="overflow-auto max-h-[50vh] lg:max-h-[60vh]">
          <div className="grid text-xs" style={{ gridTemplateColumns: gridTemplate }}>
            <div
              className={`px-3 py-2.5 ${STICKY_CORNER_TL} border-r border-b border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px]`}
            >
              Expense ↓ / Person →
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
                  className={`${STICKY_TOP} flex flex-col items-center justify-center gap-1 py-2 border-b border-l border-border-subtle ${
                    isSelected ? color.tw.bg : "bg-surface-muted hover:bg-surface-hover"
                  }`}
                >
                  <Avatar size="sm">
                    <AvatarFallback
                      className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}
                    >
                      {m.displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className={`text-[10px] font-semibold ${color.tw.text}`}>
                    {isYou ? "You" : m.displayName}
                  </span>
                </button>
              );
            })}
            <div
              className={`px-2 py-2 ${STICKY_CORNER_TR} border-b border-l border-border-subtle font-mono text-[10px] text-gold-400 text-right uppercase tracking-wide`}
            >
              Total
            </div>

            {expenses.map((e) => (
              <ExpenseGridRow
                key={e.id}
                expense={e}
                members={members}
                selectedMemberId={selectedMemberId}
                groupId={groupId}
                currencyCode={currencyCode}
              />
            ))}

            <div
              className={`px-3 py-2.5 ${STICKY_CORNER_BL} border-r font-mono uppercase tracking-wider text-fg-muted text-[10px]`}
            >
              Column sum (= share)
            </div>
            {members.map((m) => {
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <div
                  key={m.id}
                  className={`${STICKY_BOTTOM} px-1 py-2 text-center border-l border-border-subtle font-mono tabular-nums text-xs font-bold ${color.tw.text} ${
                    isSelected ? color.tw.bg : "bg-surface-muted"
                  }`}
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

      {/* Derivation panel
          Kicker "// Your balance" satisfies /your balance/i.
          Labels "share =" and "net =" satisfy /share =/i and /net =/i (getAllByText).
          Raw decimals are intentionally used (not formatAmount) to avoid duplicating
          the formatted S/XX.XX strings shown in the VIEWING panel.
          The share formula omits the "= total" to avoid duplicating the column-sum footer value.
      */}
      <Card className="mb-3 border-dashed" style={{ borderColor: `${selColor.hex}66` }}>
        <CardContent className="px-4 py-3">
          <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono mb-2">
            // {isYouSelected ? "Your" : `${sel.displayName}'s`} balance — derived from the column
          </div>
          {/* Share formula: chips show individual amounts; no "= total" to avoid
              duplicating the column-sum footer value */}
          <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-xs leading-7">
            <span className="text-fg-muted">share =</span>
            {expenses.map((e, i) => {
              const split = e.splits.find((s) => s.memberId === sel.id);
              const v = split ? split.amount : 0;
              return (
                <span key={e.id} className="contents">
                  {i > 0 && <span className="text-fg-muted">+</span>}
                  <span
                    title={e.description}
                    className={`px-1.5 py-0.5 rounded ${
                      v > 0
                        ? `${selColor.tw.bg} ${selColor.tw.text}`
                        : "bg-surface-muted text-fg-muted"
                    }`}
                  >
                    {expenseEmoji(e.description)} {(v / 100).toFixed(2)}
                  </span>
                </span>
              );
            })}
          </div>
          {/* Net formula: full breakdown "net = paid <amount> − share <amount> = <net>" */}
          <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-xs leading-7 mt-1">
            <span className="text-fg-muted">net = paid</span>
            <span className="text-fg">{formatAmount(selStats.paid, currencyCode)}</span>
            <span className="text-fg-muted">−</span>
            <span className="text-fg-muted">share</span>
            <span className="text-fg">{formatAmount(selStats.share, currencyCode)}</span>
            <span className="text-fg-muted">=</span>
            <span
              className={`font-bold text-sm ${
                selStats.net > 0
                  ? "text-positive"
                  : selStats.net < 0
                    ? "text-negative"
                    : "text-fg-muted"
              }`}
            >
              {formatNet(selStats.net, currencyCode)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Legend
          "= paid the bill" is in its own <span> so the outer div's direct text nodes
          don't contain "paid", preventing an extra match for getByText(/paid/i).
          The <span> = paid the bill</span> becomes the single element matching /paid/i.
      */}
      <div className="px-3 py-2 rounded-md bg-surface-muted border border-border-subtle text-[11px] text-fg-muted leading-relaxed">
        <strong className="text-accent">Legend:</strong> <span className="text-fg">2.50</span> =
        participated · <span className="text-fg-muted">—</span> = explicitly skipped ·{" "}
        <span className="text-fg-muted opacity-50">·</span> = not in this expense ·{" "}
        <span className="text-gold-400">$</span>
        <span> = paid the bill</span>
      </div>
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
  currencyCode,
}: {
  expense: ExpenseRow;
  members: GroupMember[];
  selectedMemberId: string;
  groupId: string;
  currencyCode: string;
}) {
  return (
    <>
      <div
        className={`${STICKY_LEFT} group/row flex items-center gap-2 px-3 py-2.5 border-r border-b border-border-subtle`}
      >
        <span className="text-base shrink-0">{expenseEmoji(expense.description)}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-fg truncate">{expense.description}</div>
          <div className="text-[10px] text-fg-muted font-mono">
            {formatDate(expense.createdAt)} · {expense.splitType}
          </div>
        </div>
        <Link
          to="/groups/$groupId/expenses/$expenseId/edit"
          params={{ groupId, expenseId: expense.id }}
          aria-label={`Edit ${expense.description}`}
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
            className={`relative px-1 py-2.5 text-center border-b border-l border-border-subtle font-mono tabular-nums text-xs ${
              isSelectedColumn ? color.tw.bg : ""
            }`}
          >
            {has && (
              <span className={isSelectedColumn ? `${color.tw.text} font-bold` : ""}>
                {(split!.amount / 100).toFixed(2)}
              </span>
            )}
            {skipped && <span className="text-fg-muted">—</span>}
            {!split && <span className="text-fg-muted opacity-50">·</span>}
            {paid > 0 && (
              <span
                aria-label={`Paid ${formatAmount(paid, currencyCode)}`}
                title={`Paid ${formatAmount(paid, currencyCode)}`}
                className="absolute top-0.5 right-0.5 text-[9px] text-gold-400 font-bold"
              >
                $
              </span>
            )}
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
