import { useEffect, useRef, useState } from "react";
import { Card, CardContent, Avatar, AvatarFallback } from "@rakoi/web-ui";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { formatAmount, formatDate, formatNet } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import { getMemberColor, type MemberColor } from "@/lib/member-color";
import type { MemberStats, UseExpensesMatrixResult } from "./use-expenses-matrix";
import { DerivationPanel } from "./parts/derivation-panel";
import { Legend } from "./parts/legend";
import { ViewingCard } from "./parts/viewing-panel";

export interface ExpensesMatrixMobileProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
  matrix: UseExpensesMatrixResult;
}

export function ExpensesMatrixMobile(props: ExpensesMatrixMobileProps) {
  const [view, setView] = useState<"focused" | "matrix">("focused");
  const { matrix, expenses, members, currentMemberId, currencyCode } = props;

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

  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
      </h2>

      <ViewToggle view={view} setView={setView} />
      <PillStrip
        members={members}
        currentMemberId={currentMemberId}
        selectedMemberId={matrix.selectedMemberId}
        setSelectedMemberId={matrix.setSelectedMemberId}
        expenses={expenses}
        currencyCode={currencyCode}
      />

      {view === "focused" ? (
        <FocusedView
          expenses={expenses}
          selected={matrix.selected}
          selectedColor={matrix.selectedColor}
          selectedStats={matrix.selectedStats}
          isYouSelected={matrix.isYouSelected}
          currencyCode={currencyCode}
        />
      ) : (
        <ScrollMatrixView
          expenses={expenses}
          members={members}
          currentMemberId={currentMemberId}
          selectedMemberId={matrix.selectedMemberId}
          setSelectedMemberId={matrix.setSelectedMemberId}
          memberShares={matrix.memberShares}
          grandTotal={matrix.grandTotal}
        />
      )}

      <DerivationPanel
        compact
        expenses={expenses}
        selected={matrix.selected}
        selectedColor={matrix.selectedColor}
        selectedStats={matrix.selectedStats}
        isYouSelected={matrix.isYouSelected}
        currencyCode={currencyCode}
      />
      <Legend variant="grid" />
    </div>
  );
}

function ViewToggle({
  view,
  setView,
}: {
  view: "focused" | "matrix";
  setView: (v: "focused" | "matrix") => void;
}) {
  const tabs: { id: "focused" | "matrix"; label: string; hint: string }[] = [
    { id: "focused", label: "Per person", hint: "tap an avatar" },
    { id: "matrix", label: "Full matrix", hint: "swipe →" },
  ];
  return (
    <div className="flex gap-1.5 p-1 mb-3 bg-surface-muted border border-border-subtle rounded-lg">
      {tabs.map((t) => {
        const active = view === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => setView(t.id)}
            className={`flex-1 flex flex-col items-center gap-0.5 py-2 px-2 rounded-md text-xs font-semibold ${
              active
                ? "bg-surface text-fg shadow-[inset_0_0_0_1px_var(--color-border)]"
                : "bg-transparent text-fg-muted"
            }`}
          >
            <span>{t.label}</span>
            <span className="text-[9px] font-mono uppercase tracking-wide text-fg-muted">
              {t.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function PillStrip({
  members,
  currentMemberId,
  selectedMemberId,
  setSelectedMemberId,
  expenses,
  currencyCode,
}: {
  members: GroupMember[];
  currentMemberId: string;
  selectedMemberId: string;
  setSelectedMemberId: (id: string) => void;
  expenses: ExpenseRow[];
  currencyCode: string;
}) {
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const node = strip.querySelector<HTMLElement>(`[data-member-id="${selectedMemberId}"]`);
    if (node && typeof node.scrollIntoView === "function") {
      node.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [selectedMemberId]);

  return (
    <div
      ref={stripRef}
      className="flex gap-2 overflow-x-auto pb-2 mb-3 -mx-3.5 px-3.5 scrollbar-none"
    >
      {members.map((m) => {
        const active = m.id === selectedMemberId;
        const isYou = m.id === currentMemberId;
        const color = getMemberColor(m.id);
        const stats = memberStats(m.id, expenses);
        return (
          <button
            key={m.id}
            type="button"
            data-member-id={m.id}
            data-testid={`pill-${m.id}`}
            onClick={() => setSelectedMemberId(m.id)}
            className={`shrink-0 inline-flex items-center gap-2 rounded-full border-[1.5px] px-3 py-1.5 transition-colors ${
              active ? `${color.tw.bg} ${color.tw.border}` : "bg-surface-muted border-border-subtle"
            }`}
          >
            <Avatar size={active ? "default" : "sm"}>
              <AvatarFallback className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}>
                {m.displayName.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="flex flex-col items-start leading-tight">
              <span className={`text-xs font-semibold ${active ? color.tw.text : "text-fg"}`}>
                {isYou ? "You" : m.displayName}
              </span>
              {active && (
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    stats.net > 0
                      ? "text-positive"
                      : stats.net < 0
                        ? "text-negative"
                        : "text-fg-muted"
                  }`}
                >
                  {formatNet(stats.net, currencyCode)}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function memberStats(memberId: string, expenses: ExpenseRow[]): MemberStats {
  let paid = 0;
  let share = 0;
  for (const e of expenses) {
    for (const p of e.paidBy) if (p.memberId === memberId) paid += p.amount;
    for (const s of e.splits) if (s.memberId === memberId) share += s.amount;
  }
  return { paid, share, net: paid - share };
}

function FocusedView({
  expenses,
  selected,
  selectedColor,
  selectedStats,
  isYouSelected,
  currencyCode,
}: {
  expenses: ExpenseRow[];
  selected: GroupMember;
  selectedColor: MemberColor;
  selectedStats: MemberStats;
  isYouSelected: boolean;
  currencyCode: string;
}) {
  return (
    <div>
      <ViewingCard
        selected={selected}
        selectedColor={selectedColor}
        selectedStats={selectedStats}
        isYouSelected={isYouSelected}
        currencyCode={currencyCode}
      />

      <Card className="overflow-hidden mb-3">
        <div className="flex items-center justify-between px-3.5 py-2 bg-surface-muted border-b border-border-subtle font-mono text-[10px] uppercase tracking-widest text-fg-muted">
          <span>Expense</span>
          <span>Their share</span>
        </div>
        {expenses.map((e, i) => {
          const split = e.splits.find((s) => s.memberId === selected.id);
          const has = split && split.amount > 0;
          const skipped = split && split.amount === 0;
          const notIncluded = !split;
          const last = i === expenses.length - 1;
          return (
            <div
              key={e.id}
              className={`flex items-center gap-3 px-3.5 py-3 ${
                last ? "" : "border-b border-border-subtle"
              } ${notIncluded ? "opacity-55" : ""}`}
            >
              <div className="w-9 h-9 shrink-0 rounded-md bg-surface-muted flex items-center justify-center text-lg">
                {expenseEmoji(e.description)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-fg truncate">{e.description}</div>
                <div className="text-[10px] text-fg-muted font-mono flex items-center gap-1.5">
                  <span>{formatDate(e.createdAt)}</span>
                  <span>·</span>
                  <span>{formatAmount(e.amount, currencyCode)}</span>
                </div>
              </div>
              <div className="text-right shrink-0">
                {has && (
                  <div
                    className={`font-mono tabular-nums text-base font-bold ${selectedColor.tw.text}`}
                  >
                    {formatAmount(split!.amount, currencyCode)}
                  </div>
                )}
                {skipped && <div className="text-xs italic text-fg-muted">didn&apos;t owe</div>}
                {notIncluded && (
                  <div className="text-xs italic text-fg-muted">didn&apos;t participate</div>
                )}
              </div>
            </div>
          );
        })}
        <div
          className={`flex items-center justify-between px-3.5 py-3 border-t ${selectedColor.tw.border} ${selectedColor.tw.bg}`}
        >
          <span className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
            Total = their share
          </span>
          <span className={`font-mono tabular-nums text-base font-bold ${selectedColor.tw.text}`}>
            {formatAmount(selectedStats.share, currencyCode)}
          </span>
        </div>
      </Card>
    </div>
  );
}

function paidByMember(expense: ExpenseRow, memberId: string): number {
  return expense.paidBy
    .filter((p) => p.memberId === memberId)
    .reduce((sum, p) => sum + p.amount, 0);
}

function ScrollMatrixView({
  expenses,
  members,
  currentMemberId,
  selectedMemberId,
  setSelectedMemberId,
  memberShares,
  grandTotal,
}: {
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  selectedMemberId: string;
  setSelectedMemberId: (id: string) => void;
  memberShares: Record<string, number>;
  grandTotal: number;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollPct, setScrollPct] = useState(0);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setScrollPct(max > 0 ? el.scrollLeft / max : 0);
  };

  const colW = 64;
  const descW = 160;
  const totalW = 72;
  const innerW = descW + members.length * colW + totalW;

  return (
    <div className="mb-3">
      <div className="flex items-center justify-between px-1 mb-2 font-mono text-[10px] tracking-wider text-fg-muted">
        <span>← swipe to see more people →</span>
        <div className="w-[60px] h-[3px] bg-border-subtle rounded-full relative">
          <div
            className="absolute top-0 h-[3px] w-[30%] rounded-full bg-accent"
            style={{ left: `${scrollPct * 70}%` }}
          />
        </div>
      </div>

      <div
        ref={scrollRef}
        className="overflow-x-auto rounded-lg border border-border-subtle bg-surface"
        onScroll={onScroll}
      >
        <div
          className="grid text-xs"
          style={{
            gridTemplateColumns: `${descW}px repeat(${members.length}, ${colW}px) ${totalW}px`,
            width: innerW,
          }}
        >
          <div className="px-2.5 py-2.5 bg-surface-muted border-b border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[9px]">
            Expense ↓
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
                className={`flex flex-col items-center gap-1 py-2 border-b border-l border-border-subtle transition-colors ${isSelected ? "" : "bg-surface-muted"}`}
                style={isSelected ? { backgroundColor: `${color.hex}33` } : undefined}
              >
                <Avatar size="sm">
                  <AvatarFallback
                    className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}
                  >
                    {m.displayName.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span
                  className={`text-[9px] font-semibold w-full text-center px-1 truncate ${color.tw.text}`}
                >
                  {isYou ? "You" : m.displayName}
                </span>
              </button>
            );
          })}
          <div className="px-2 py-2 bg-surface-muted border-b border-l border-border-subtle font-mono text-[9px] text-gold-400 text-right uppercase tracking-wider">
            Total
          </div>

          {expenses.map((e) => {
            return (
              <div key={`row-${e.id}`} className="contents">
                <div className="px-2.5 py-2.5 border-b border-border-subtle flex items-center gap-2">
                  <span className="text-base shrink-0">{expenseEmoji(e.description)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-fg truncate">{e.description}</div>
                    <div className="text-[9px] text-fg-muted font-mono">
                      {formatDate(e.createdAt)}
                    </div>
                  </div>
                </div>
                {members.map((m) => {
                  const split = e.splits.find((s) => s.memberId === m.id);
                  const has = split && split.amount > 0;
                  const skipped = split && split.amount === 0;
                  const isSelectedColumn = m.id === selectedMemberId;
                  const color = getMemberColor(m.id);
                  const paid = paidByMember(e, m.id);
                  return (
                    <div
                      key={`cell-${e.id}-${m.id}`}
                      className="relative px-1 py-2 text-center border-b border-l border-border-subtle font-mono tabular-nums text-[11px]"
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
                          <span
                            className={
                              isSelectedColumn || paid > 0 ? `${color.tw.text} font-bold` : ""
                            }
                          >
                            {(split!.amount / 100).toFixed(2)}
                          </span>
                        )}
                        {skipped && <span className="text-fg-muted">—</span>}
                        {!split && (
                          <span className="text-fg-muted opacity-60 text-[10px] font-mono">
                            n/a
                          </span>
                        )}
                        {paid > 0 && (
                          <span
                            className={`text-[8px] font-mono uppercase tracking-wider px-1 rounded ${color.tw.text}`}
                            style={{ backgroundColor: `${color.hex}26` }}
                          >
                            paid by
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div className="px-2 py-2.5 border-b border-l border-border-subtle bg-surface-muted/40 font-mono tabular-nums text-[11px] text-gold-400 text-right">
                  {(e.amount / 100).toFixed(2)}
                </div>
              </div>
            );
          })}

          <div className="px-2.5 py-2.5 bg-surface-muted font-mono uppercase tracking-wider text-fg-muted text-[9px]">
            Sum
          </div>
          {members.map((m) => {
            const isSelected = m.id === selectedMemberId;
            const color = getMemberColor(m.id);
            return (
              <div
                key={`sum-${m.id}`}
                className={`px-1 py-2.5 text-center border-l border-border-subtle font-mono tabular-nums text-[11px] font-bold ${color.tw.text} ${isSelected ? "" : "bg-surface-muted"}`}
                style={isSelected ? { backgroundColor: `${color.hex}33` } : undefined}
              >
                {(memberShares[m.id]! / 100).toFixed(2)}
              </div>
            );
          })}
          <div className="px-2 py-2.5 bg-surface-muted border-l border-border-subtle font-mono tabular-nums text-xs font-bold text-gold-400 text-right">
            {(grandTotal / 100).toFixed(2)}
          </div>
        </div>
      </div>
    </div>
  );
}
