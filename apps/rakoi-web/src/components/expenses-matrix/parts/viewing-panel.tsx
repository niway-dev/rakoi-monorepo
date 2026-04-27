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
