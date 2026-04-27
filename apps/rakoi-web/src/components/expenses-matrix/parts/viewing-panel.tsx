import { Card, CardContent, Avatar, AvatarFallback } from "@rakoi/web-ui";
import type { GroupMember } from "@rakoi/application/groups";
import type { MemberColor } from "@/lib/member-color";
import { formatAmount, formatNet } from "@/lib/format";
import type { MemberStats } from "../use-expenses-matrix";

export interface ViewingPanelProps {
  selected: GroupMember;
  selectedColor: MemberColor;
  selectedStats: MemberStats;
  isYouSelected: boolean;
  currencyCode: string;
}

export function ViewingBar({
  selected,
  selectedColor,
  selectedStats,
  isYouSelected,
  currencyCode,
}: ViewingPanelProps) {
  return (
    <Card className="mb-3" style={{ borderColor: `${selectedColor.hex}55` }}>
      <CardContent className="flex items-center gap-3 px-4 py-3">
        <Avatar size="sm">
          <AvatarFallback className={`${selectedColor.tw.bg} ${selectedColor.tw.text} font-bold`}>
            {selected.displayName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono">
            Viewing · click any column to switch
          </div>
          <div className="text-sm font-semibold text-fg truncate">
            {isYouSelected ? "Your breakdown" : `${selected.displayName}'s breakdown`}
          </div>
        </div>
        <div className="flex gap-3 font-mono tabular-nums text-right shrink-0">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-fg-muted">Paid</div>
            <div className="text-sm text-fg font-display font-bold">
              {formatAmount(selectedStats.paid, currencyCode)}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-fg-muted">Share</div>
            <div className="text-sm text-fg font-display font-bold">
              {formatAmount(selectedStats.share, currencyCode)}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-fg-muted">Net</div>
            <div
              className={`text-sm font-display font-bold ${
                selectedStats.net > 0
                  ? "text-positive"
                  : selectedStats.net < 0
                    ? "text-negative"
                    : "text-fg-muted"
              }`}
            >
              {formatNet(selectedStats.net, currencyCode)}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function ViewingCard({
  selected,
  selectedColor,
  selectedStats,
  isYouSelected,
  currencyCode,
}: ViewingPanelProps) {
  return (
    <div
      className={`p-4 mb-3 rounded-xl border ${selectedColor.tw.border}`}
      style={{
        backgroundImage: `linear-gradient(180deg, ${selectedColor.hex}10, transparent)`,
      }}
    >
      <div className="flex items-center gap-3 mb-3">
        <Avatar size="lg">
          <AvatarFallback className={`${selectedColor.tw.bg} ${selectedColor.tw.text} font-bold`}>
            {selected.displayName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div>
          <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono">
            Viewing
          </div>
          <div className="text-base font-semibold text-fg">
            {isYouSelected ? "Your breakdown" : `${selected.displayName}'s breakdown`}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
        <StatBlock label="Paid" value={formatAmount(selectedStats.paid, currencyCode)} />
        <StatBlock label="Owes" value={formatAmount(selectedStats.share, currencyCode)} />
        <StatBlock
          label="Net"
          value={formatNet(selectedStats.net, currencyCode)}
          big
          tone={selectedStats.net > 0 ? "positive" : selectedStats.net < 0 ? "negative" : "neutral"}
        />
      </div>
    </div>
  );
}

interface StatBlockProps {
  label: string;
  value: string;
  big?: boolean;
  tone?: "positive" | "negative" | "neutral";
}

function StatBlock({ label, value, big = false, tone = "neutral" }: StatBlockProps) {
  const valueClass =
    tone === "positive" ? "text-positive" : tone === "negative" ? "text-negative" : "text-fg-muted";
  const valueSize = big ? "text-base" : "text-sm";
  return (
    <div className="rounded-md bg-surface-muted border border-border-subtle px-2.5 py-2">
      <div className="text-[9px] uppercase tracking-widest text-fg-muted">{label}</div>
      <div className={`font-bold ${valueSize} ${valueClass}`}>{value}</div>
    </div>
  );
}
