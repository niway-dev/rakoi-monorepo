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

    const groups = await repos.groupRepo.findByIds(memberships.map((m) => m.groupId));

    // Build a map of groupId → memberId for balance lookups
    const memberIdByGroup = new Map(memberships.map((m) => [m.groupId, m.memberId]));

    const summaries: GroupSummary[] = [];

    for (const group of groups) {
      const memberId = memberIdByGroup.get(group.id)!;
      const [memberCount, stats, memberBalance, activeMembers] = await Promise.all([
        repos.memberRepo.getActiveMemberCount(group.id),
        repos.expenseRepo.getStats(group.id),
        repos.balanceRepo.getMemberBalance(group.id, memberId),
        repos.memberRepo.getActiveMembers(group.id),
      ]);

      const memberPreviews: MemberPreview[] = activeMembers
        .slice(0, MAX_MEMBER_PREVIEWS)
        .map((m) => ({
          memberId: m.memberId,
          displayName: m.displayName,
          initials: getInitials(m.displayName),
        }));

      summaries.push({
        id: group.id,
        name: group.name,
        description: group.description,
        currencyCode: group.currencyCode,
        category: group.category,
        memberCount,
        totalExpenses: stats.totalExpenses,
        userBalance: memberBalance.balance,
        pinnedAt: group.pinnedAt,
        importantAt: group.importantAt,
        archivedAt: group.archivedAt,
        memberPreviews,
      });
    }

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
