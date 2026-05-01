import { formatTimeAgo, formatAmount } from "@/lib/format";
import type { ActivityItem } from "@/lib/groups/groups-activity";

export type GroupsPreviewActivityProps = {
  items: readonly ActivityItem[] | null;
  currencyCode: string;
  loading?: boolean;
};

export function GroupsPreviewActivity({
  items,
  currencyCode,
  loading,
}: GroupsPreviewActivityProps) {
  return (
    <div className="bg-surface border border-border rounded-xl px-3.5 py-3">
      <div className="text-[9px] font-mono text-fg-muted tracking-wider uppercase mb-2.5">
        Recent Activity
      </div>

      {loading || !items ? (
        <div data-testid="activity-loading" className="flex flex-col gap-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="size-2 rounded-full bg-fg/10 animate-pulse shrink-0" />
              <div className="flex-1 space-y-1">
                <div
                  className="h-2.5 rounded-full bg-fg/10 animate-pulse"
                  style={{ maxWidth: `${55 + (i % 3) * 15}%` }}
                />
                <div className="h-2 w-10 rounded-full bg-fg/10 animate-pulse" />
              </div>
              <div className="h-2.5 w-12 rounded-full bg-fg/10 animate-pulse shrink-0" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="text-xs text-fg-muted text-center py-2">No activity yet</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item) => (
            <div key={item.id} className="flex items-start gap-2">
              <div
                className={[
                  "size-2 rounded-full shrink-0 mt-[3px]",
                  item.type === "expense" ? "bg-accent" : "bg-positive",
                ].join(" ")}
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs leading-tight truncate">{item.label}</p>
                <p className="text-[10px] text-fg-muted mt-0.5">{formatTimeAgo(item.date)}</p>
              </div>
              <span className="text-[11px] font-mono tabular-nums font-bold text-fg-muted shrink-0">
                {formatAmount(item.amount, currencyCode)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
