import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupMemberRepository,
  GroupRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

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

      const recentReminders = await notificationRepo.findRecentByType(
        [debtor.userId],
        NOTIFICATION_TYPES.SETTLEMENT_REQUEST,
        24 * 60,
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
