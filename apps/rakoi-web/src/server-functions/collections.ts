import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  BalanceRepository,
  NotificationRepository,
  SettlementRepository,
  PaymentRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES, PAYMENT_STATUSES, SETTLEMENT_STATUSES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export type CollectionItem = {
  groupId: string;
  groupName: string;
  currencyCode: string;
  debtorMemberId: string;
  debtorName: string;
  debtorIsOffline: boolean;
  creditorMemberId: string;
  amount: number;
};

export const getCollections = createServerFn({ method: "GET" }).handler(
  withErrorHandling("getCollections", async () => {
    const session = await requireAuth();

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);
    const groupRepo = new GroupRepository(db);
    const balanceRepo = new BalanceRepository(db);

    const memberships = await memberRepo.getGroupIdsForUser(session.user.id);
    if (memberships.length === 0) return [] as CollectionItem[];

    const groups = await groupRepo.findByIds(memberships.map((m) => m.groupId));
    const groupMap = new Map(groups.map((g) => [g.id, g]));

    const collections: CollectionItem[] = [];

    // Fetch members and balances for all groups in parallel
    const groupData = await Promise.all(
      memberships.map(async ({ groupId }) => {
        const activeMembers = await memberRepo.getActiveMembers(groupId);
        const memberIds = activeMembers.map((m) => m.memberId);
        const balances = await balanceRepo.getAllMemberBalances(groupId, memberIds);
        return { groupId, activeMembers, balances };
      }),
    );

    const groupDataMap = new Map(groupData.map((d) => [d.groupId, d]));

    for (const { groupId, memberId: currentMemberId } of memberships) {
      const group = groupMap.get(groupId);
      if (!group) continue;

      const data = groupDataMap.get(groupId);
      if (!data) continue;
      const { activeMembers, balances } = data;

      // Find who owes the current user (simplified debts)
      const debtors: { memberId: string; amount: number }[] = [];
      const creditors: { memberId: string; amount: number }[] = [];
      for (const m of activeMembers) {
        const bal = balances[m.memberId]!;
        if (bal.balance < 0) debtors.push({ memberId: m.memberId, amount: Math.abs(bal.balance) });
        else if (bal.balance > 0) creditors.push({ memberId: m.memberId, amount: bal.balance });
      }
      debtors.sort((a, b) => b.amount - a.amount);
      creditors.sort((a, b) => b.amount - a.amount);

      let i = 0,
        j = 0;
      while (i < debtors.length && j < creditors.length) {
        const transfer = Math.min(debtors[i]!.amount, creditors[j]!.amount);
        if (transfer > 0 && creditors[j]!.memberId === currentMemberId) {
          const debtor = activeMembers.find((m) => m.memberId === debtors[i]!.memberId);
          collections.push({
            groupId,
            groupName: group.name,
            currencyCode: group.currencyCode,
            debtorMemberId: debtors[i]!.memberId,
            debtorName: debtor?.displayName ?? "Unknown",
            debtorIsOffline: debtor?.isOffline ?? false,
            creditorMemberId: currentMemberId,
            amount: transfer,
          });
        }
        debtors[i]!.amount -= transfer;
        creditors[j]!.amount -= transfer;
        if (debtors[i]!.amount === 0) i++;
        if (creditors[j]!.amount === 0) j++;
      }
    }

    return collections;
  }),
);

export const sendReminder = createServerFn({ method: "POST" })
  .inputValidator((input: { groupId: string; debtorMemberId: string; amount: number }) => {
    if (!input.groupId || !input.debtorMemberId) throw new Error("Missing required fields");
    return input;
  })
  .handler(
    withErrorHandling("sendReminder", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const groupRepo = new GroupRepository(db);
      const notificationRepo = new NotificationRepository(db);

      const { groupId, debtorMemberId, amount } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member");

      const group = await groupRepo.findById(groupId);
      const activeMembers = await memberRepo.getActiveMembers(groupId);
      const debtor = activeMembers.find((m) => m.memberId === debtorMemberId);

      if (!debtor || !debtor.userId || debtor.isOffline) {
        throw Errors.forbidden("Cannot send reminder to offline member");
      }

      // Rate limit: max 1 reminder per debtor per group per 24 hours
      const recentReminders = await notificationRepo.findRecentByType(
        [debtor.userId],
        NOTIFICATION_TYPES.SETTLEMENT_REQUEST,
        24 * 60, // 24 hours in minutes
      );
      const alreadySent = recentReminders.some((n) => {
        try {
          const parsed = JSON.parse(n.data ?? "{}");
          return parsed.group_id === groupId;
        } catch {
          return false;
        }
      });
      if (alreadySent) {
        throw Errors.rateLimited("Reminder already sent in the last 24 hours");
      }

      const displayAmount = (amount / 100).toFixed(2);

      await notificationRepo.create({
        userId: debtor.userId,
        type: NOTIFICATION_TYPES.SETTLEMENT_REQUEST,
        title: `${session.user.name} reminds you: S/${displayAmount}`,
        body: `You owe S/${displayAmount} in ${group?.name ?? "a group"}`,
        data: JSON.stringify({
          group_id: groupId,
          amount,
          from_member: membership.id,
          to_member: debtorMemberId,
        }),
      });

      return { success: true };
    }),
  );

export const markAsPaid = createServerFn({ method: "POST" })
  .inputValidator(
    (input: {
      groupId: string;
      debtorId: string;
      creditorId: string;
      amount: number;
      method: string;
    }) => {
      if (!input.groupId || !input.debtorId || !input.creditorId)
        throw new Error("Missing required fields");
      if (input.amount <= 0) throw new Error("Amount must be positive");
      return input;
    },
  )
  .handler(
    withErrorHandling("markAsPaid", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const settlementRepo = new SettlementRepository(db);
      const paymentRepo = new PaymentRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const groupRepo = new GroupRepository(db);

      const { groupId, debtorId, creditorId, amount, method } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member");

      // Only the creditor can mark a debt as paid
      if (membership.id !== creditorId) {
        throw Errors.forbidden("Only the creditor can mark a payment as received");
      }

      // Create settlement + auto-confirmed payment in one flow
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

      // Set resolved_at
      await settlementRepo.updateRemainingAmount(
        settlement.id,
        0,
        SETTLEMENT_STATUSES.SETTLED,
        new Date(),
      );

      // Notify debtor if registered
      const activeMembers = await memberRepo.getActiveMembers(groupId);
      const debtor = activeMembers.find((m) => m.memberId === debtorId);
      if (debtor?.userId && !debtor.isOffline) {
        const group = await groupRepo.findById(groupId);
        const displayAmount = (amount / 100).toFixed(2);
        await notificationRepo.create({
          userId: debtor.userId,
          type: NOTIFICATION_TYPES.CREDITOR_MARKED_PAID,
          title: `${session.user.name} marked S/${displayAmount} as paid`,
          body: `Payment marked in ${group?.name ?? "a group"}`,
          data: JSON.stringify({ group_id: groupId, settlement_id: settlement.id }),
        });
      }

      return settlement;
    }),
  );
