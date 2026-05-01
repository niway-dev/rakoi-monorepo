import { getCategoryIcon } from "@/lib/groups/group-category";
import { formatNet } from "@/lib/format";

export type GroupsListRowGroup = {
  id: string;
  name: string;
  category: string;
  memberCount: number;
  userBalance: number;
  currencyCode: string;
};

export type GroupsListRowProps = {
  group: GroupsListRowGroup;
  selected: boolean;
  onSelect: (id: string) => void;
};

export function GroupsListRow({ group, selected, onSelect }: GroupsListRowProps) {
  const icon = getCategoryIcon(group.category);
  const balanceColor =
    group.userBalance > 0
      ? "text-positive"
      : group.userBalance < 0
        ? "text-negative"
        : "text-fg-muted";
  return (
    <button
      type="button"
      data-selected={selected}
      onClick={() => onSelect(group.id)}
      aria-label={group.name}
      className={[
        "w-full text-left flex items-center gap-2.5 px-3.5 py-2.5",
        "transition-colors cursor-pointer",
        selected
          ? "bg-surface border-l-2 border-accent"
          : "border-l-2 border-transparent hover:bg-surface/50",
      ].join(" ")}
    >
      <div
        className={[
          "size-8 rounded-lg flex items-center justify-center text-base shrink-0",
          selected ? "bg-accent/10" : icon.bg,
        ].join(" ")}
      >
        {icon.emoji}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <span className="text-[13px] font-semibold truncate flex-1">{group.name}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-fg-muted font-mono">{group.memberCount} members</span>
          <span className={`text-[11px] font-bold font-mono tabular-nums ${balanceColor}`}>
            {formatNet(group.userBalance, group.currencyCode)}
          </span>
        </div>
      </div>
    </button>
  );
}
