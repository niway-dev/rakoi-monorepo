import type {
  IGroupRepository,
  IGroupMemberRepository,
  IBalanceRepository,
  IExpenseRepository,
} from "@rakoi/domain/repositories";
import type { Result } from "@rakoi/domain/types";

export type MemberPreview = {
  memberId: string;
  displayName: string;
  initials: string;
};

export type GroupSummary = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  category: string;
  memberCount: number;
  totalExpenses: number;
  expenseCount: number;
  userBalance: number;
  pinnedAt: Date | null;
  importantAt: Date | null;
  archivedAt: Date | null;
  memberPreviews: MemberPreview[];
};

export type ListGroupsError = { code: "UNKNOWN"; message: string };

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

const MAX_MEMBER_PREVIEWS = 3;

export async function listGroups(
  repos: {
    groupRepo: IGroupRepository;
    memberRepo: IGroupMemberRepository;
    balanceRepo: IBalanceRepository;
    expenseRepo: IExpenseRepository;
  },
  userId: string,
): Promise<Result<GroupSummary[], ListGroupsError>> {
  try {
    const memberships = await repos.memberRepo.getGroupIdsForUser(userId);
    if (memberships.length === 0) {
      return { data: [], error: null };
    }

    const groupIds = memberships.map((m) => m.groupId);
    const balanceEntries = memberships.map((m) => ({ groupId: m.groupId, memberId: m.memberId }));
    const membershipByGroupId = Object.fromEntries(memberships.map((m) => [m.groupId, m]));

    const [groups, memberCounts, allStats, allBalances, allMembers] = await Promise.all([
      repos.groupRepo.findByIds(groupIds),
      repos.memberRepo.getActiveMemberCountsByGroupIds(groupIds),
      repos.expenseRepo.getStatsByGroupIds(groupIds),
      repos.balanceRepo.getBalancesForMembers(balanceEntries),
      repos.memberRepo.getActiveMembersByGroupIds(groupIds),
    ]);

    const summaries: GroupSummary[] = groups.map((group) => {
      const membership = membershipByGroupId[group.id];
      const members = allMembers[group.id] ?? [];
      const memberPreviews: MemberPreview[] = members.slice(0, MAX_MEMBER_PREVIEWS).map((m) => ({
        memberId: m.memberId,
        displayName: m.displayName,
        initials: getInitials(m.displayName),
      }));

      return {
        id: group.id,
        name: group.name,
        description: group.description,
        currencyCode: group.currencyCode,
        category: group.category,
        memberCount: memberCounts[group.id] ?? 0,
        totalExpenses: allStats[group.id]?.totalExpenses ?? 0,
        expenseCount: allStats[group.id]?.expenseCount ?? 0,
        userBalance: allBalances[group.id]?.balance ?? 0,
        pinnedAt: membership?.pinnedAt ?? null,
        importantAt: group.importantAt,
        archivedAt: group.archivedAt,
        memberPreviews,
      };
    });

    return { data: summaries, error: null };
  } catch (error) {
    console.error(
      JSON.stringify({
        fn: "useCase:listGroups",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }),
    );
    return {
      data: null,
      error: { code: "UNKNOWN", message: "Failed to load groups" },
    };
  }
}
