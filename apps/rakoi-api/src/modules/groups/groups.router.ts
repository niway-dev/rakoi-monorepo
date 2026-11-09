import { implement, ORPCError } from "@orpc/server";
import { Effect, Layer } from "effect";
import { groupsContract } from "@rakoi/api-contract";
import { logError } from "../../utils/log";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  MemberRepoLive,
  PaymentRepoLive,
  SettlementRepoLive,
  GroupRepoLive,
  GroupInviteRepoLive,
  ExpenseRepoLive,
  BalanceRepoLive,
  NotificationRepoLive,
} from "@rakoi/infra-db/layers";
import {
  GroupMemberRepository,
  GroupRepository,
  GroupInviteRepository,
  NotificationRepository,
  ExpenseRepository,
  BalanceRepository,
  SettlementRepository,
  PaymentRepository,
} from "@rakoi/infra-db/repositories";
import { generateInviteCode } from "@rakoi/domain/constants";
import { computeCurrencyBalances, simplifyByCurrency } from "@rakoi/domain/balances";
import { NOTIFICATION_TYPES, PAYMENT_STATUSES, SETTLEMENT_STATUSES } from "@rakoi/domain/constants";
import { authMiddleware } from "../../middleware/auth";
import { env } from "../../env";
import {
  createGroup as createGroupUseCase,
  listGroups as listGroupsUseCase,
  getGroupDetail as getGroupDetailUseCase,
  deleteGroup as deleteGroupUseCase,
  updateGroup as updateGroupUseCase,
  addOfflineMember as addOfflineMemberUseCase,
  removeGroupMember as removeGroupMemberUseCase,
  toggleGroupPin as toggleGroupPinUseCase,
} from "@rakoi/application/groups";
import {
  createExpense as createExpenseUseCase,
  updateExpense as updateExpenseUseCase,
  deleteExpense as deleteExpenseUseCase,
} from "@rakoi/application/expenses";
import { createSettlement as createSettlementUseCase } from "@rakoi/application/settlements";
import { createPayment as createPaymentUseCase } from "@rakoi/application/payments";
import {
  NotMember,
  GroupNotFound,
  NotAdmin,
  MemberNotFound,
  SelfSettlement,
  NotParty,
  InvalidCrossSettlement,
  ExpenseNotFound,
  NotExpenseOwner,
  InvalidPayers,
  InvalidSplits,
  InvalidExtras,
  SettlementNotFound,
  SettlementOverpaid,
  AlreadySettled,
} from "@rakoi/application/errors";
import { createLedgerEntryFromExpense } from "@rakoi/application/wallet";
import { LedgerEntryRepoLive } from "@rakoi/infra-db/layers";
import { LedgerEntryRepository } from "@rakoi/infra-db/repositories";

const db = createDatabaseClient(env.DATABASE_URL);

const appLayer = Layer.mergeAll(
  MemberRepoLive(db),
  PaymentRepoLive(db),
  SettlementRepoLive(db),
  GroupRepoLive(db),
  GroupInviteRepoLive(db),
  ExpenseRepoLive(db),
  BalanceRepoLive(db),
  NotificationRepoLive(db),
);

const walletLayer = LedgerEntryRepoLive(db);

// Direct repo instances for getBalances (inline, no use case) and new handlers
const memberRepo = new GroupMemberRepository(db);
const groupRepo = new GroupRepository(db);
const expenseRepo = new ExpenseRepository(db);
const balanceRepo = new BalanceRepository(db);
const settlementRepo = new SettlementRepository(db);
const paymentRepo = new PaymentRepository(db);
const inviteRepo = new GroupInviteRepository(db);
const notificationRepo = new NotificationRepository(db);
const ledgerRepo = new LedgerEntryRepository(db);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run<T>(effect: Effect.Effect<T, any, never>): Promise<T> {
  return Effect.runPromise(effect);
}

const impl = implement(groupsContract).$context<{ headers: Headers }>();

export const groupsRouter = impl.router({
  createGroup: impl.createGroup.use(authMiddleware).handler(async ({ input, context }) => {
    const { id: userId, name: userName } = context.user;
    let group;
    try {
      group = await run(createGroupUseCase(input, userId, userName).pipe(Effect.provide(appLayer)));
    } catch (e) {
      logError("api:createGroup", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create group" });
    }
    return { data: group, error: null };
  }),

  listGroups: impl.listGroups.use(authMiddleware).handler(async ({ context }) => {
    const userId = context.user.id;
    let groups;
    try {
      groups = await run(listGroupsUseCase(userId).pipe(Effect.provide(appLayer)));
    } catch (e) {
      logError("api:listGroups", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load groups" });
    }
    return { data: groups, error: null };
  }),

  getGroupDetail: impl.getGroupDetail.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId } = input;
    const userId = context.user.id;
    let detail;
    try {
      detail = await run(getGroupDetailUseCase(groupId, userId).pipe(Effect.provide(appLayer)));
    } catch (e) {
      if (e instanceof NotMember || e instanceof GroupNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      logError("api:getGroupDetail", String(e), { userId, groupId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load group" });
    }
    return { data: detail, error: null };
  }),

  getBalances: impl.getBalances.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId } = input;
    const userId = context.user.id;

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      logError("api:getBalances", `User ${userId} is not an active member of group ${groupId}`, {
        userId,
        groupId,
      });
      throw new ORPCError("NOT_FOUND", { message: "Not found" });
    }

    const group = await groupRepo.findById(groupId);
    if (!group) {
      logError("api:getBalances", `Group ${groupId} not found`, { userId, groupId });
      throw new ORPCError("NOT_FOUND", { message: "Not found" });
    }

    const expensesRaw = await expenseRepo.findByGroupId(groupId);

    const expenses = await Promise.all(
      expensesRaw.map(async (expense) => {
        const [paidBy, splits] = await Promise.all([
          expenseRepo.getPayersForExpense(expense.id),
          expenseRepo.getSplitsForExpense(expense.id),
        ]);
        return { ...expense, paidBy, splits };
      }),
    );

    const activeMembers = await memberRepo.getActiveMembers(groupId);
    const memberIds = activeMembers.map((m) => m.memberId);
    const memberBalances = await balanceRepo.getAllMemberBalances(groupId, memberIds);

    const memberNameMap: Record<string, string> = {};
    const memberBreakdown = activeMembers.map((member) => {
      memberNameMap[member.memberId] = member.displayName;
      const bal = memberBalances[member.memberId]!;
      return {
        memberId: member.memberId,
        displayName: member.displayName,
        isOffline: member.isOffline,
        totalPaid: bal.totalPaid,
        totalOwed: bal.totalOwed,
        totalSent: bal.totalSent,
        totalReceived: bal.totalReceived,
        balance: bal.balance,
      };
    });

    const simplifiedDebts = computeSimplifiedDebts(memberBreakdown, memberNameMap);

    const settlementsRaw = await settlementRepo.findByGroupId(groupId);
    const nonDeleted = settlementsRaw.filter((s) => !s.deletedAt);

    const settlementRows = await Promise.all(
      nonDeleted.map(async (s) => {
        const payments = await paymentRepo.findBySettlementId(s.id);
        return {
          id: s.id,
          debtorId: s.debtorId,
          debtorName: memberNameMap[s.debtorId] ?? "Unknown",
          creditorId: s.creditorId,
          creditorName: memberNameMap[s.creditorId] ?? "Unknown",
          originalAmount: s.originalAmount,
          remainingAmount: s.remainingAmount,
          status: s.status,
          fromCurrency: s.fromCurrency,
          createdAt: s.createdAt,
          payments: payments.map((p) => ({
            id: p.id,
            amount: p.amount,
            method: p.method,
            status: p.status,
            submittedBy: p.submittedBy,
            submitterName: memberNameMap[p.submittedBy] ?? "Unknown",
            note: p.note,
            disputeReason: p.disputeReason,
            confirmedAt: p.confirmedAt,
            disputedAt: p.disputedAt,
            createdAt: p.createdAt,
          })),
        };
      }),
    );

    const totalExpenses = expensesRaw.reduce((sum, e) => sum + e.amount, 0);

    // Multi-currency (doc 04): per-(member,currency) ledger + debts simplified
    // per currency. Additive — legacy fields above stay identical for
    // mono-currency groups; consumers migrate to these when ready.
    const balancesByCurrency = computeCurrencyBalances(
      expenses.map((e) => ({
        currencyCode: e.currencyCode,
        paidBy: e.paidBy,
        splits: e.splits,
      })),
      // Single-entry model (doc 05, decision 2026-08-04): a settlement reduces
      // the debt only in its `fromCurrency`. payment.amount is already the
      // fromCurrency amount (amountFromMinor); toCurrency/rate are audit-only.
      // Legacy same-currency settlements have fromCurrency NULL → group currency.
      settlementRows.map((s) => ({
        debtorId: s.debtorId,
        creditorId: s.creditorId,
        currency: s.fromCurrency ?? group.currencyCode,
        payments: s.payments,
      })),
    );
    const simplifiedDebtsByCurrency = simplifyByCurrency(balancesByCurrency).map((d) => ({
      ...d,
      fromName: memberNameMap[d.fromMemberId] ?? "Unknown",
      toName: memberNameMap[d.toMemberId] ?? "Unknown",
    }));

    return {
      data: {
        currentMemberId: membership.id,
        currencyCode: group.currencyCode,
        totalExpenses,
        expenses,
        memberBreakdown,
        simplifiedDebts,
        settlements: settlementRows,
        balancesByCurrency,
        simplifiedDebtsByCurrency,
      },
      error: null,
    };
  }),

  createSettlement: impl.createSettlement
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const {
        groupId,
        debtorId,
        creditorId,
        amount,
        fromCurrency,
        toCurrency,
        rate,
        amountToMinor,
      } = input;
      const userId = context.user.id;
      let settlement;
      try {
        settlement = await run(
          createSettlementUseCase(
            {
              groupId,
              debtorId,
              creditorId,
              amount,
              fromCurrency,
              toCurrency,
              rate,
              amountToMinor,
            },
            userId,
          ).pipe(Effect.provide(appLayer)),
        );
      } catch (e) {
        if (e instanceof SelfSettlement) {
          throw new ORPCError("BAD_REQUEST", { message: "Cannot settle with yourself" });
        }
        if (e instanceof InvalidCrossSettlement) {
          throw new ORPCError("BAD_REQUEST", {
            message: `Invalid cross-currency settlement: ${e.reason}`,
          });
        }
        if (e instanceof NotMember || e instanceof NotParty) {
          throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
        }
        logError("api:createSettlement", String(e), { userId });
        throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create settlement" });
      }
      return { data: settlement, error: null };
    }),

  createExpense: impl.createExpense.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, splitType, ...rest } = input;
    const userId = context.user.id;
    let expense;
    try {
      expense = await run(
        createExpenseUseCase({ groupId, splitType: splitType ?? "even", ...rest }, userId).pipe(
          Effect.provide(appLayer),
        ),
      );
    } catch (e) {
      if (e instanceof NotMember || e instanceof GroupNotFound) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      if (e instanceof InvalidPayers || e instanceof InvalidSplits || e instanceof InvalidExtras) {
        throw new ORPCError("BAD_REQUEST", { message: String(e) });
      }
      logError("api:createExpense", String(e), { userId });
      throw new ORPCError("BAD_REQUEST", { message: "Failed to create expense" });
    }

    // Non-fatal: create ledger entries for each member with a positive split
    (async () => {
      try {
        const splits = await expenseRepo.getSplitsForExpense(expense.id);
        const activeMembers = await memberRepo.getActiveMembers(groupId);
        const memberUserMap: Record<string, string | null> = {};
        for (const m of activeMembers) {
          memberUserMap[m.memberId] = m.userId ?? null;
        }
        await Promise.all(
          splits
            .filter((s) => s.amount > 0)
            .map((s) => {
              const memberUserId = memberUserMap[s.memberId];
              if (!memberUserId) return Promise.resolve();
              return run(
                createLedgerEntryFromExpense(
                  {
                    expenseId: expense.id,
                    splitAmount: s.amount,
                    currency: expense.currencyCode,
                    description: expense.description,
                    date: expense.createdAt,
                  },
                  memberUserId,
                ).pipe(Effect.provide(walletLayer)),
              );
            }),
        );
      } catch (e) {
        logError("api:createExpense:walletSync", String(e), { expenseId: expense.id });
      }
    })();

    return { data: expense, error: null };
  }),

  updateExpense: impl.updateExpense.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, expenseId, splitType, ...rest } = input;
    const userId = context.user.id;
    let expense;
    try {
      expense = await run(
        updateExpenseUseCase(
          { groupId, expenseId, splitType: splitType ?? "even", ...rest },
          userId,
        ).pipe(Effect.provide(appLayer)),
      );
    } catch (e) {
      if (e instanceof NotMember || e instanceof ExpenseNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      if (e instanceof InvalidPayers || e instanceof InvalidSplits || e instanceof InvalidExtras) {
        throw new ORPCError("BAD_REQUEST", { message: String(e) });
      }
      logError("api:updateExpense", String(e), { userId });
      throw new ORPCError("BAD_REQUEST", { message: "Failed to update expense" });
    }

    // Non-fatal: mark related ledger entries out of sync
    ledgerRepo.markOutOfSyncBySourceId(expense.id).catch((e) => {
      logError("api:updateExpense:walletSync", String(e), { expenseId: expense.id });
    });

    return { data: expense, error: null };
  }),

  deleteExpense: impl.deleteExpense.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, expenseId } = input;
    const userId = context.user.id;
    let result;
    try {
      result = await run(
        deleteExpenseUseCase(expenseId, groupId, userId).pipe(Effect.provide(appLayer)),
      );
    } catch (e) {
      if (e instanceof NotMember || e instanceof ExpenseNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      if (e instanceof NotExpenseOwner) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      logError("api:deleteExpense", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to delete expense" });
    }
    return { data: result, error: null };
  }),

  createPayment: impl.createPayment.use(authMiddleware).handler(async ({ input, context }) => {
    const { settlementId, amount, method, note } = input;
    const userId = context.user.id;
    let payment;
    try {
      payment = await run(
        createPaymentUseCase({ settlementId, amount, method, note }, userId).pipe(
          Effect.provide(appLayer),
        ),
      );
    } catch (e) {
      if (e instanceof SettlementNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      if (e instanceof AlreadySettled || e instanceof SettlementOverpaid) {
        throw new ORPCError("BAD_REQUEST", { message: "Failed to create payment" });
      }
      if (e instanceof NotMember || e instanceof NotParty) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      logError("api:createPayment", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create payment" });
    }
    return { data: payment, error: null };
  }),

  getGroupByInviteCode: impl.getGroupByInviteCode
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const userId = context.user.id;
      const invite = await inviteRepo.findActiveByCode(input.code);
      if (!invite) throw new ORPCError("NOT_FOUND", { message: "Not found" });

      const group = await groupRepo.findById(invite.groupId);
      if (!group) throw new ORPCError("NOT_FOUND", { message: "Not found" });

      const memberCount = await memberRepo.getActiveMemberCount(group.id);
      const existing = await memberRepo.findByGroupAndUser(group.id, userId);

      let userMembershipStatus: "active" | "left" | "none" = "none";
      if (existing && !existing.leftAt) userMembershipStatus = "active";
      else if (existing && existing.leftAt) userMembershipStatus = "left";

      const offlineMembers =
        userMembershipStatus === "none"
          ? await memberRepo.listUnclaimedOfflineMembers(group.id)
          : [];

      return {
        data: {
          group: {
            id: group.id,
            name: group.name,
            description: group.description,
            memberCount,
            currencyCode: group.currencyCode,
          },
          userMembershipStatus,
          offlineMembers,
        },
        error: null,
      };
    }),

  joinGroup: impl.joinGroup.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const invite = await inviteRepo.findActiveByCode(input.inviteCode);
    if (!invite) throw new ORPCError("NOT_FOUND", { message: "Invite not found" });

    const group = await groupRepo.findById(invite.groupId);
    if (!group) throw new ORPCError("NOT_FOUND", { message: "Group not found" });

    const existing = await memberRepo.findByGroupAndUser(group.id, userId);

    if (input.claimMemberId) {
      if (existing && !existing.leftAt)
        throw new ORPCError("BAD_REQUEST", { message: "Already a member" });
      try {
        await memberRepo.claimOfflineMember({
          groupId: group.id,
          memberId: input.claimMemberId,
          userId,
        });
      } catch (e) {
        throw new ORPCError("CONFLICT", {
          message: e instanceof Error ? e.message : "Could not claim member",
        });
      }
      await inviteRepo.incrementUseCount(invite.id);
      return { data: { groupId: group.id, groupName: group.name }, error: null };
    }

    if (!existing || existing.leftAt) {
      if (existing?.leftAt) {
        await memberRepo.rejoin(existing.id);
      } else {
        await memberRepo.addMember(group.id, userId, context.user.name, "member");
      }
      await inviteRepo.incrementUseCount(invite.id);

      const admins = await memberRepo.getActiveMembersWithUserInfo(group.id);
      const adminNotifications = admins
        .filter((m) => m.role === "admin" && m.userId && m.userId !== userId)
        .map((m) => ({
          userId: m.userId!,
          type: NOTIFICATION_TYPES.MEMBER_JOINED,
          title: `${context.user.name} joined ${group.name}`,
          data: JSON.stringify({ group_id: group.id, group_name: group.name }),
        }));
      if (adminNotifications.length > 0) await notificationRepo.createMany(adminNotifications);
    }

    return { data: { groupId: group.id, groupName: group.name }, error: null };
  }),

  deleteGroup: impl.deleteGroup.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    try {
      await run(deleteGroupUseCase(input.groupId, userId).pipe(Effect.provide(appLayer)));
    } catch (e) {
      if (e instanceof NotMember || e instanceof GroupNotFound || e instanceof NotAdmin) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      logError("api:deleteGroup", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to delete group" });
    }
    return { data: { deleted: true }, error: null };
  }),

  updateGroup: impl.updateGroup.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, name, category } = input;
    const userId = context.user.id;
    try {
      await run(
        updateGroupUseCase(groupId, { name, category }, userId).pipe(Effect.provide(appLayer)),
      );
    } catch (e) {
      if (e instanceof NotMember || e instanceof GroupNotFound || e instanceof NotAdmin) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      logError("api:updateGroup", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to update group" });
    }
    return { data: { updated: true }, error: null };
  }),

  addOfflineMember: impl.addOfflineMember
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const userId = context.user.id;
      let member;
      try {
        member = await run(
          addOfflineMemberUseCase(input.groupId, input.displayName, userId).pipe(
            Effect.provide(appLayer),
          ),
        );
      } catch (e) {
        if (e instanceof NotMember || e instanceof GroupNotFound) {
          throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
        }
        logError("api:addOfflineMember", String(e), { userId });
        throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to add member" });
      }
      return { data: { memberId: member.id }, error: null };
    }),

  removeGroupMember: impl.removeGroupMember
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const userId = context.user.id;
      try {
        await run(
          removeGroupMemberUseCase(input.groupId, input.memberId, userId).pipe(
            Effect.provide(appLayer),
          ),
        );
      } catch (e) {
        if (e instanceof NotMember || e instanceof GroupNotFound || e instanceof MemberNotFound) {
          throw new ORPCError("NOT_FOUND", { message: "Not found" });
        }
        logError("api:removeGroupMember", String(e), { userId });
        throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to remove member" });
      }
      return { data: { removed: true }, error: null };
    }),

  toggleGroupPin: impl.toggleGroupPin.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    let result;
    try {
      result = await run(
        toggleGroupPinUseCase(input.groupId, userId).pipe(Effect.provide(appLayer)),
      );
    } catch (e) {
      if (e instanceof NotMember || e instanceof GroupNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Not found" });
      }
      logError("api:toggleGroupPin", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to toggle pin" });
    }
    return { data: { pinned: !!result.pinnedAt }, error: null };
  }),

  regenerateInviteCode: impl.regenerateInviteCode
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const userId = context.user.id;
      const membership = await memberRepo.verifyActiveMembership(input.groupId, userId);
      if (!membership || membership.role !== "admin") {
        throw new ORPCError("FORBIDDEN", { message: "Only admins can regenerate invite codes" });
      }
      const oldInvite = await inviteRepo.findActiveByGroupId(input.groupId);
      if (oldInvite) await inviteRepo.deactivate(oldInvite.id);
      const newInvite = await inviteRepo.create({
        groupId: input.groupId,
        code: generateInviteCode(),
        createdBy: userId,
      });
      return { data: { code: newInvite.code }, error: null };
    }),

  updateInviteSettings: impl.updateInviteSettings
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const userId = context.user.id;
      const membership = await memberRepo.verifyActiveMembership(input.groupId, userId);
      if (!membership || membership.role !== "admin") {
        throw new ORPCError("FORBIDDEN", { message: "Only admins can manage invite settings" });
      }
      const invite = await inviteRepo.findActiveByGroupId(input.groupId);
      if (!invite) throw new ORPCError("NOT_FOUND", { message: "Active invite not found" });
      const expiresAt = input.expiresInDays
        ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
        : null;
      await inviteRepo.updateSettings(invite.id, { maxUses: input.maxUses, expiresAt });
      return { data: { success: true }, error: null };
    }),

  markAsPaid: impl.markAsPaid.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const { groupId, debtorId, creditorId, amount, method } = input;
    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) throw new ORPCError("FORBIDDEN", { message: "Not a member" });
    if (membership.id !== creditorId) {
      throw new ORPCError("FORBIDDEN", { message: "Only creditor can mark as paid" });
    }

    const settlement = await settlementRepo.create({
      groupId,
      debtorId,
      creditorId,
      originalAmount: amount,
      remainingAmount: 0,
      status: SETTLEMENT_STATUSES.SETTLED,
    });
    await paymentRepo.create({
      settlementId: settlement.id,
      amount,
      method,
      status: PAYMENT_STATUSES.CONFIRMED,
      submittedBy: creditorId,
      confirmedAt: new Date(),
    });
    await settlementRepo.updateRemainingAmount(
      settlement.id,
      0,
      SETTLEMENT_STATUSES.SETTLED,
      new Date(),
    );

    const activeMembers = await memberRepo.getActiveMembers(groupId);
    const debtor = activeMembers.find((m) => m.memberId === debtorId);
    if (debtor?.userId && !debtor.isOffline) {
      const group = await groupRepo.findById(groupId);
      const displayAmount = (amount / 100).toFixed(2);
      await notificationRepo.create({
        userId: debtor.userId,
        type: NOTIFICATION_TYPES.CREDITOR_MARKED_PAID,
        title: `${context.user.name} marked S/${displayAmount} as paid`,
        body: `Payment marked in ${group?.name ?? "a group"}`,
        data: JSON.stringify({ group_id: groupId, settlement_id: settlement.id }),
      });
    }
    return { data: { settlementId: settlement.id }, error: null };
  }),
});

type MemberBreakdown = {
  memberId: string;
  displayName: string;
  isOffline: boolean;
  totalPaid: number;
  totalOwed: number;
  balance: number;
};

function computeSimplifiedDebts(members: MemberBreakdown[], nameMap: Record<string, string>) {
  const debtors: { memberId: string; amount: number }[] = [];
  const creditors: { memberId: string; amount: number }[] = [];

  for (const member of members) {
    if (member.balance < 0) {
      debtors.push({ memberId: member.memberId, amount: Math.abs(member.balance) });
    } else if (member.balance > 0) {
      creditors.push({ memberId: member.memberId, amount: member.balance });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const debts: {
    fromMemberId: string;
    fromName: string;
    toMemberId: string;
    toName: string;
    amount: number;
  }[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const transfer = Math.min(debtors[i]!.amount, creditors[j]!.amount);
    if (transfer > 0) {
      debts.push({
        fromMemberId: debtors[i]!.memberId,
        fromName: nameMap[debtors[i]!.memberId] ?? "Unknown",
        toMemberId: creditors[j]!.memberId,
        toName: nameMap[creditors[j]!.memberId] ?? "Unknown",
        amount: transfer,
      });
    }
    debtors[i]!.amount -= transfer;
    creditors[j]!.amount -= transfer;
    if (debtors[i]!.amount === 0) i++;
    if (creditors[j]!.amount === 0) j++;
  }

  return debts;
}
