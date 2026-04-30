import { ArrowRight } from "lucide-react";
import { Button } from "@rakoi/web-ui";
import { formatAmount } from "@/lib/format";
import { getCategoryIcon } from "@/lib/groups/group-category";

export type GroupsPreviewHeaderGroup = {
  id: string;
  name: string;
  category: string;
  memberCount: number;
  expenseCount: number;
  totalExpenses: number;
  currencyCode: string;
};

export type GroupsPreviewHeaderProps = {
  group: GroupsPreviewHeaderGroup;
  onOpen: (id: string) => void;
};

export function GroupsPreviewHeader({ group, onOpen }: GroupsPreviewHeaderProps) {
  const icon = getCategoryIcon(group.category);
  return (
    <div className="flex items-center gap-3.5 mb-4">
      <div
        className={`size-12 rounded-xl flex items-center justify-center text-2xl shrink-0 ${icon.bg}`}
      >
        {icon.emoji}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xl font-bold tracking-tight">{group.name}</div>
        <div className="text-[11px] text-fg-muted mt-0.5">
          {group.memberCount} members · {group.expenseCount} expenses ·{" "}
          {formatAmount(group.totalExpenses, group.currencyCode)} total
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={() => onOpen(group.id)}
        className="rounded-full shrink-0"
      >
        Open group <ArrowRight className="size-3.5" />
      </Button>
    </div>
  );
}
