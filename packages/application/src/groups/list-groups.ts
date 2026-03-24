import type {
  IGroupRepository,
  IGroupMemberRepository,
  IBalanceRepository,
  IExpenseRepository,
} from "@rakoi/domain/repositories";
import type { Result } from "@rakoi/domain/types";

export type GroupSummary = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  memberCount: number;
  totalExpenses: number;
  userBalance: number;
};

export type ListGroupsError = { code: "UNKNOWN"; message: string };

export async function listGroups(
  repos: {
    groupRepo: IGroupRepository;
    memberRepo: IGroupMemberRepository;
    balanceRepo: IBalanceRepository;
    expenseRepo: IExpenseRepository;
  },
  userId: string,
): Promise<Result<GroupSummary[], ListGroupsError>> {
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
    const [memberCount, stats, memberBalance] = await Promise.all([
      repos.memberRepo.getActiveMemberCount(group.id),
      repos.expenseRepo.getStats(group.id),
      repos.balanceRepo.getMemberBalance(group.id, memberId),
    ]);

    summaries.push({
      id: group.id,
      name: group.name,
      description: group.description,
      currencyCode: group.currencyCode,
      memberCount,
      totalExpenses: stats.totalExpenses,
      userBalance: memberBalance.balance,
    });
  }

  return { data: summaries, error: null };
}
