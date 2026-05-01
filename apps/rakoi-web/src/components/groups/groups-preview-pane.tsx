import { useGroupsShell } from "./use-groups-shell";
import { useGroupBalances } from "@/hooks/use-group-balances";
import { GroupsPreviewEmptyState } from "./groups-preview-empty-state";
import { GroupsPreviewHeader, type GroupsPreviewHeaderGroup } from "./groups-preview-header";
import { GroupsPreviewBalanceHero } from "./groups-preview-balance-hero";
import { GroupsPreviewMembers } from "./groups-preview-members";
import { GroupsPreviewActivity } from "./groups-preview-activity";
import { deriveRecentActivity } from "@/lib/groups/groups-activity";

export type GroupsPreviewPaneGroup = GroupsPreviewHeaderGroup & { userBalance: number };

export type GroupsPreviewPaneProps = {
  group: GroupsPreviewPaneGroup | null;
  isAdmin: boolean;
  onOpenGroup: (id: string) => void;
  onOpenSettings?: () => void;
};

export function GroupsPreviewPane({
  group,
  isAdmin,
  onOpenGroup,
  onOpenSettings,
}: GroupsPreviewPaneProps) {
  const { isMobile, openSidebar } = useGroupsShell();
  const balances = useGroupBalances(group?.id ?? null);

  if (!group) {
    return <GroupsPreviewEmptyState />;
  }

  const balancesPayload = balances.data?.data;
  const memberBreakdown = balancesPayload?.memberBreakdown ?? null;
  const currentMemberId = balancesPayload?.currentMemberId ?? null;
  const recentActivity = deriveRecentActivity(
    balancesPayload?.expenses ?? [],
    balancesPayload?.settlements ?? [],
    currentMemberId,
  );

  return (
    <div className="min-h-full">
      <div className="px-7 py-6">
        <GroupsPreviewHeader
          group={group}
          isAdmin={isAdmin}
          onOpen={onOpenGroup}
          onBack={isMobile ? openSidebar : undefined}
          onOpenSettings={onOpenSettings}
        />
        <GroupsPreviewBalanceHero balance={group.userBalance} currencyCode={group.currencyCode} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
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
          <GroupsPreviewActivity
            items={balances.isPending ? null : recentActivity}
            currencyCode={group.currencyCode}
            loading={balances.isPending}
          />
        </div>
      </div>
    </div>
  );
}
