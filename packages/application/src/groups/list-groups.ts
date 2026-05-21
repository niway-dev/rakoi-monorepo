import { Effect } from "effect";
import { GroupRepo, MemberRepo, BalanceRepo, ExpenseRepo } from "../services";
import { InternalError } from "../errors";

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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

const MAX_MEMBER_PREVIEWS = 3;

export const listGroups = (
  userId: string,
): Effect.Effect<
  GroupSummary[],
  InternalError,
  GroupRepo | MemberRepo | BalanceRepo | ExpenseRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const groupRepo = yield* GroupRepo;
    const expenseRepo = yield* ExpenseRepo;
    const balanceRepo = yield* BalanceRepo;

    const memberships = yield* Effect.tryPromise({
      try: () => memberRepo.getGroupIdsForUser(userId),
      catch: (e) => {
        // TEMP diagnostic: surface the real neon error behind drizzle's wrapper.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const anyE = e as any;
        // eslint-disable-next-line no-console
        console.error(
          "[listGroups.getGroupIdsForUser] cause chain:",
          JSON.stringify({
            msg: anyE?.message ?? String(e),
            name: anyE?.name,
            causeMsg: anyE?.cause?.message,
            causeName: anyE?.cause?.name,
            causeCode: anyE?.cause?.code,
            causeCauseMsg: anyE?.cause?.cause?.message,
            sourceError: anyE?.sourceError?.message,
          }),
        );
        return new InternalError({ operation: "listGroups.getGroupIdsForUser" });
      },
    });

    if (memberships.length === 0) {
      return [];
    }

    const groupIds = memberships.map((m) => m.groupId);
    const balanceEntries = memberships.map((m) => ({ groupId: m.groupId, memberId: m.memberId }));
    const membershipByGroupId = Object.fromEntries(memberships.map((m) => [m.groupId, m]));

    const [groups, memberCounts, allStats, allBalances, allMembers] = yield* Effect.all(
      [
        Effect.tryPromise({
          try: () => groupRepo.findByIds(groupIds),
          catch: () => new InternalError({ operation: "listGroups.findByIds" }),
        }),
        Effect.tryPromise({
          try: () => memberRepo.getActiveMemberCountsByGroupIds(groupIds),
          catch: () =>
            new InternalError({ operation: "listGroups.getActiveMemberCountsByGroupIds" }),
        }),
        Effect.tryPromise({
          try: () => expenseRepo.getStatsByGroupIds(groupIds),
          catch: () => new InternalError({ operation: "listGroups.getStatsByGroupIds" }),
        }),
        Effect.tryPromise({
          try: () => balanceRepo.getBalancesForMembers(balanceEntries),
          catch: () => new InternalError({ operation: "listGroups.getBalancesForMembers" }),
        }),
        Effect.tryPromise({
          try: () => memberRepo.getActiveMembersByGroupIds(groupIds),
          catch: () => new InternalError({ operation: "listGroups.getActiveMembersByGroupIds" }),
        }),
      ],
      { concurrency: "unbounded" },
    );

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

    return summaries;
  });
