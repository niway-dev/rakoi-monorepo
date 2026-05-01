import { formatAmount } from "@/lib/format";
import type { GroupsSummary } from "@/lib/groups/groups-summary";
import type { GroupsFilter } from "@/lib/groups/groups-segments";

export type GroupsSummaryTilesProps = {
  summary: GroupsSummary;
  filter: GroupsFilter;
  onFilterChange: (next: GroupsFilter) => void;
  currencyCode: string;
};

export function GroupsSummaryTiles({
  summary,
  filter,
  onFilterChange,
  currencyCode,
}: GroupsSummaryTilesProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <SummaryTile
        label="You owe"
        amount={summary.youOwe}
        sign="negative"
        groupCount={summary.oweGroups}
        active={filter === "owe"}
        onClick={() => onFilterChange(filter === "owe" ? "all" : "owe")}
        currencyCode={currencyCode}
        accent="negative"
      />
      <SummaryTile
        label="Owed to you"
        amount={summary.owedToYou}
        sign="positive"
        groupCount={summary.owedGroups}
        active={filter === "owed"}
        onClick={() => onFilterChange(filter === "owed" ? "all" : "owed")}
        currencyCode={currencyCode}
        accent="positive"
      />
    </div>
  );
}

type SummaryTileProps = {
  label: string;
  amount: number;
  sign: "positive" | "negative";
  groupCount: number;
  active: boolean;
  onClick: () => void;
  currencyCode: string;
  accent: "positive" | "negative";
};

function SummaryTile({
  label,
  amount,
  sign,
  groupCount,
  active,
  onClick,
  currencyCode,
  accent,
}: SummaryTileProps) {
  const formatted = formatAmount(amount, currencyCode);
  const display = sign === "negative" && amount > 0 ? `−${formatted}` : formatted;
  const accentText = accent === "positive" ? "text-positive" : "text-negative";
  const accentBgActive = accent === "positive" ? "bg-positive-muted" : "bg-negative-muted";
  const accentBorderActive =
    accent === "positive" ? "border-positive-border" : "border-negative-border";
  const accentBorderIdle = accent === "positive" ? "border-positive/20" : "border-negative/20";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        "text-left rounded-xl px-3 py-2.5 transition-colors border",
        active ? `${accentBgActive} ${accentBorderActive}` : `bg-transparent ${accentBorderIdle}`,
      ].join(" ")}
    >
      <div className="text-[9px] font-mono text-fg-muted tracking-wider uppercase mb-1">
        {label}
      </div>
      <div className={`text-lg font-bold font-mono tabular-nums leading-tight ${accentText}`}>
        {display}
      </div>
      <div className="text-[10px] text-fg-muted mt-1">
        {groupCount} {groupCount === 1 ? "group" : "groups"}
      </div>
    </button>
  );
}
