import { Card, CardContent } from "@rakoi/web-ui";
import type { ExpenseRow } from "@rakoi/api-contract";
import type { GroupMember } from "@rakoi/api-contract";
import { useTranslations } from "@rakoi/i18n";
import type { MemberColor } from "@/lib/member-color";
import { formatAmount, formatNet } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import type { MemberStats } from "../use-expenses-matrix";

export interface DerivationPanelProps {
  expenses: ExpenseRow[];
  selected: GroupMember;
  selectedColor: MemberColor;
  selectedStats: MemberStats;
  isYouSelected: boolean;
  currencyCode: string;
  compact?: boolean;
}

export function DerivationPanel({
  expenses,
  selected,
  selectedColor,
  selectedStats,
  isYouSelected,
  currencyCode,
  compact = false,
}: DerivationPanelProps) {
  const t = useTranslations("expenses");
  const chipsLineHeight = compact ? "leading-[2]" : "leading-7";
  const chipsTextSize = compact ? "text-[11px]" : "text-xs";
  const innerPadding = compact ? "px-3 py-3" : "px-4 py-3";

  return (
    <Card className="mb-3 border-dashed" style={{ borderColor: `${selectedColor.hex}66` }}>
      <CardContent className={innerPadding}>
        <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono mb-2">
          {isYouSelected
            ? t("matrix.yourBalance")
            : t("matrix.memberBalance", { name: selected.displayName })}
        </div>
        <div
          className={`flex flex-wrap items-center gap-1.5 font-mono tabular-nums ${chipsTextSize} ${chipsLineHeight}`}
        >
          <span className="text-fg-muted">{t("matrix.shareEquals")}</span>
          {expenses.map((e, i) => {
            const split = e.splits.find((s) => s.memberId === selected.id);
            const v = split ? split.amount : 0;
            return (
              <span key={e.id} className="contents">
                {i > 0 && <span className="text-fg-muted">+</span>}
                <span
                  title={e.description}
                  className={`px-1.5 py-0.5 rounded ${
                    v > 0
                      ? `${selectedColor.tw.bg} ${selectedColor.tw.text}`
                      : "bg-surface-muted text-fg-muted"
                  }`}
                >
                  {expenseEmoji(e.description)} {(v / 100).toFixed(2)}
                </span>
              </span>
            );
          })}
        </div>
        <div
          className={`flex flex-wrap items-center gap-1.5 font-mono tabular-nums ${chipsTextSize} ${chipsLineHeight} mt-1`}
        >
          <span className="text-fg-muted">{t("matrix.netPaid")}</span>
          <span className="text-fg">{formatAmount(selectedStats.paid, currencyCode)}</span>
          <span className="text-fg-muted">−</span>
          <span className="text-fg-muted">share</span>
          <span className="text-fg">{formatAmount(selectedStats.share, currencyCode)}</span>
          <span className="text-fg-muted">=</span>
          <span
            className={`font-bold text-sm ${
              selectedStats.net > 0
                ? "text-positive"
                : selectedStats.net < 0
                  ? "text-negative"
                  : "text-fg-muted"
            }`}
          >
            {formatNet(selectedStats.net, currencyCode)}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
