import { ChevronLeft } from "lucide-react";
import { useGroupsShell } from "./use-groups-shell";
import { useGroupBalances } from "@/hooks/use-group-balances";
import { GroupsPreviewEmptyState } from "./groups-preview-empty-state";
import { GroupsPreviewHeader, type GroupsPreviewHeaderGroup } from "./groups-preview-header";
import { GroupsPreviewBalanceHero } from "./groups-preview-balance-hero";
import { GroupsPreviewMembers } from "./groups-preview-members";

export type GroupsPreviewPaneGroup = GroupsPreviewHeaderGroup & { userBalance: number };

export type GroupsPreviewPaneProps = {
  group: GroupsPreviewPaneGroup | null;
  onOpenGroup: (id: string) => void;
};

export function GroupsPreviewPane({ group, onOpenGroup }: GroupsPreviewPaneProps) {
  const { isMobile, openSidebar } = useGroupsShell();
  const balances = useGroupBalances(group?.id ?? null);

  if (!group) {
    return <GroupsPreviewEmptyState />;
  }

  const balancesPayload = balances.data?.data;
  const memberBreakdown = balancesPayload?.memberBreakdown ?? null;
  const currentMemberId = balancesPayload?.currentMemberId ?? null;

  return (
    <div className="min-h-full">
      {isMobile && (
        <header className="sticky top-0 z-10 flex items-center gap-2 px-3 h-12 border-b border-border bg-bg-deep">
          <button
            type="button"
            onClick={openSidebar}
            className="size-8 -ml-1 rounded-md flex items-center justify-center text-fg-muted bg-transparent border-none cursor-pointer"
            aria-label="Back to groups"
          >
            <ChevronLeft className="size-5" />
          </button>
          <span className="text-sm font-semibold truncate">{group.name}</span>
        </header>
      )}

      <div className="px-7 py-6">
        <GroupsPreviewHeader group={group} onOpen={onOpenGroup} />
        <GroupsPreviewBalanceHero balance={group.userBalance} currencyCode={group.currencyCode} />

        <GroupsPreviewMembers
          members={
            memberBreakdown
              ? memberBreakdown.map((m) => ({
                  memberId: m.memberId,
                  displayName: m.displayName,
                  balance: m.balance,
                  isOffline: m.isOffline,
                }))
              : null
          }
          currentMemberId={currentMemberId}
          currencyCode={group.currencyCode}
          loading={balances.isPending}
        />
      </div>
    </div>
  );
}
