import { useMemo } from "react";
import { Card, CardContent, Avatar, AvatarFallback } from "@rakoi/web-ui";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { formatDate } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";

interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

export function ExpensesMatrix({ expenses, members, currentMemberId }: ExpensesMatrixProps) {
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

  const gridTemplate = `minmax(200px, 1fr) repeat(${members.length}, minmax(72px, 1fr)) minmax(80px, auto)`;

  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
      </h2>

      <Card className="overflow-hidden">
        <div className="overflow-auto max-h-[60vh]">
          <div className="grid text-xs" style={{ gridTemplateColumns: gridTemplate }}>
            {/* Header row */}
            <div className="px-3 py-2.5 bg-surface-muted border-b border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Expense ↓ / Person →
            </div>
            {members.map((m) => {
              const isYou = m.id === currentMemberId;
              return (
                <button
                  key={m.id}
                  type="button"
                  className="flex flex-col items-center justify-center gap-1 py-2 bg-surface-muted border-b border-l border-border-subtle hover:bg-surface-hover"
                >
                  <Avatar size="sm">
                    <AvatarFallback className="bg-accent-muted text-accent text-[10px] font-bold">
                      {m.displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-[10px] font-semibold">{isYou ? "You" : m.displayName}</span>
                </button>
              );
            })}
            <div className="px-2 py-2 bg-surface-muted border-b border-l border-border-subtle font-mono text-[10px] text-gold-400 text-right uppercase tracking-wide">
              Total
            </div>

            {/* Expense rows */}
            {expenses.map((e) => (
              <ExpenseGridRow key={e.id} expense={e} members={members} />
            ))}

            {/* Footer */}
            <div className="px-3 py-2.5 bg-surface-muted font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Column sum (= share)
            </div>
            {members.map((m) => (
              <div
                key={m.id}
                className="px-1 py-2 text-center bg-surface-muted border-l border-border-subtle font-mono tabular-nums text-xs font-bold"
              >
                {(memberShares[m.id]! / 100).toFixed(2)}
              </div>
            ))}
            <div className="px-2 py-2 bg-surface-muted border-l border-border-subtle font-mono tabular-nums text-sm font-bold text-gold-400 text-right">
              {(grandTotal / 100).toFixed(2)}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ExpenseGridRow({ expense, members }: { expense: ExpenseRow; members: GroupMember[] }) {
  return (
    <>
      {/* Description column */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border-subtle">
        <span className="text-base shrink-0">{expenseEmoji(expense.description)}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-fg truncate">{expense.description}</div>
          <div className="text-[10px] text-fg-muted font-mono">
            {formatDate(expense.createdAt)} · {expense.splitType}
          </div>
        </div>
      </div>

      {/* Member cells */}
      {members.map((m) => {
        const split = expense.splits.find((s) => s.memberId === m.id);
        const has = split && split.amount > 0;
        const skipped = split && split.amount === 0;
        return (
          <div
            key={m.id}
            className="px-1 py-2.5 text-center border-b border-l border-border-subtle font-mono tabular-nums text-xs"
          >
            {has && <span>{(split!.amount / 100).toFixed(2)}</span>}
            {skipped && <span className="text-fg-muted">—</span>}
            {!split && <span className="text-fg-muted opacity-50">·</span>}
          </div>
        );
      })}

      {/* Total column */}
      <div className="px-2 py-2.5 border-b border-l border-border-subtle font-mono tabular-nums text-xs text-gold-400 text-right bg-surface-muted/40">
        {(expense.amount / 100).toFixed(2)}
      </div>
    </>
  );
}
