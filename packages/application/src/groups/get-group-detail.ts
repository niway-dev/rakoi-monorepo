import { Effect } from "effect";
import { GroupRepo, MemberRepo, BalanceRepo, ExpenseRepo, GroupInviteRepo } from "../services";
import { GroupNotFound, NotMember, InternalError } from "../errors";
import type { CurrencyAmount } from "./list-groups";

export type GroupDetail = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  inviteCode: string | null;
  inviteMaxUses: number | null;
  inviteUseCount: number;
  inviteExpiresAt: Date | null;
  totalExpenses: number;
  totalExpensesByCurrency: CurrencyAmount[];
  expenseCount: number;
  memberCount: number;
  userBalance: number;
  balancesByCurrency: CurrencyAmount[];
  type: string;
  category: string;
  userPinnedAt: Date | null;
};

export type GroupMember = {
  id: string;
  userId: string | null;
  displayName: string;
  email: string | null;
  role: string;
  isOffline: boolean;
  balance: number;
};

export type GroupDetailResult = {
  group: GroupDetail;
  members: GroupMember[];
  currentMemberId: string;
};

export const getGroupDetail = (
  groupId: string,
  userId: string,
): Effect.Effect<
  GroupDetailResult,
  NotMember | GroupNotFound | InternalError,
  GroupRepo | MemberRepo | BalanceRepo | ExpenseRepo | GroupInviteRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const groupRepo = yield* GroupRepo;
    const expenseRepo = yield* ExpenseRepo;
    const balanceRepo = yield* BalanceRepo;
    const inviteRepo = yield* GroupInviteRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, userId),
      catch: () => new InternalError({ operation: "getGroupDetail.verifyActiveMembership" }),
    });
    if (!membership) yield* Effect.fail(new NotMember());

    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(groupId),
      catch: () => new InternalError({ operation: "getGroupDetail.findById" }),
    });
    if (!group) yield* Effect.fail(new GroupNotFound());

    const [stats, memberCount, userBalance, balancesByCurrencyRows, invite] = yield* Effect.all(
      [
        Effect.tryPromise({
          try: () => expenseRepo.getStats(groupId),
          catch: () => new InternalError({ operation: "getGroupDetail.getStats" }),
        }),
        Effect.tryPromise({
          try: () => memberRepo.getActiveMemberCount(groupId),
          catch: () => new InternalError({ operation: "getGroupDetail.getActiveMemberCount" }),
        }),
        Effect.tryPromise({
          try: () => balanceRepo.getMemberBalance(groupId, membership!.id),
          catch: () => new InternalError({ operation: "getGroupDetail.getMemberBalance" }),
        }),
        Effect.tryPromise({
          try: () =>
            balanceRepo.getBalancesByCurrencyForMembers([{ groupId, memberId: membership!.id }]),
          catch: () =>
            new InternalError({ operation: "getGroupDetail.getBalancesByCurrencyForMembers" }),
        }),
        Effect.tryPromise({
          try: () => inviteRepo.findActiveByGroupId(groupId),
          catch: () => new InternalError({ operation: "getGroupDetail.findActiveByGroupId" }),
        }),
      ],
      { concurrency: "unbounded" },
    );

    const activeMembers = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMembersWithUserInfo(groupId),
      catch: () => new InternalError({ operation: "getGroupDetail.getActiveMembersWithUserInfo" }),
    });

    const memberIds = activeMembers.map((m) => m.memberId);
    const memberBalances = yield* Effect.tryPromise({
      try: () => balanceRepo.getAllMemberBalances(groupId, memberIds),
      catch: () => new InternalError({ operation: "getGroupDetail.getAllMemberBalances" }),
    });

    const members: GroupMember[] = activeMembers.map((member) => ({
      id: member.memberId,
      userId: member.userId,
      displayName: member.displayName,
      email: member.email,
      role: member.role,
      isOffline: member.isOffline,
      balance: memberBalances[member.memberId]?.balance ?? 0,
    }));

    const detail: GroupDetail = {
      id: group!.id,
      name: group!.name,
      description: group!.description,
      currencyCode: group!.currencyCode,
      inviteCode: invite?.code ?? null,
      inviteMaxUses: invite?.maxUses ?? null,
      inviteUseCount: invite?.useCount ?? 0,
      inviteExpiresAt: invite?.expiresAt ?? null,
      totalExpenses: stats.totalExpenses,
      totalExpensesByCurrency: stats.totalsByCurrency,
      expenseCount: stats.expenseCount,
      memberCount,
      userBalance: userBalance.balance,
      balancesByCurrency: balancesByCurrencyRows
        .filter((row) => row.groupId === groupId && row.memberId === membership!.id)
        .map((row) => ({ currency: row.currency, amountMinor: row.amountMinor })),
      type: group!.type,
      category: group!.category,
      userPinnedAt: membership!.pinnedAt,
    };

    return {
      group: detail,
      members,
      currentMemberId: membership!.id,
    };
  });
