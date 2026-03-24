import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  SettlementRepository,
  BillingPeriodRepository,
  RecurringConfigRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type GenerateBillingPeriodInput = {
  configId: string;
  groupId: string;
};

export const generateBillingPeriod = createServerFn({ method: "POST" })
  .inputValidator((input: GenerateBillingPeriodInput) => {
    if (!input.configId) throw new Error("Config ID is required");
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(
    withErrorHandling("generateBillingPeriod", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const groupRepo = new GroupRepository(db);
      const memberRepo = new GroupMemberRepository(db);
      const expenseRepo = new ExpenseRepository(db);
      const settlementRepo = new SettlementRepository(db);
      const billingPeriodRepo = new BillingPeriodRepository(db);
      const configRepo = new RecurringConfigRepository(db);
      const notificationRepo = new NotificationRepository(db);

      const { configId, groupId } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member");

      const config = await configRepo.findById(configId);
      if (!config || config.groupId !== groupId) {
        throw Errors.notFound("Config");
      }
      if (!config.isActive) {
        throw Errors.validation("This recurring payment is paused");
      }

      const group = await groupRepo.findById(groupId);
      if (!group) throw Errors.notFound("Group");

      // Calculate period start/end
      const now = new Date();
      const periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const periodEnd = calculatePeriodEnd(periodStart, config.frequency);

      // Create billing period
      const billingPeriod = await billingPeriodRepo.create({
        groupId,
        periodStart,
        periodEnd,
        totalAmount: config.amount,
      });

      // Determine participating members
      const activeMembers = await memberRepo.getActiveMembers(groupId);
      let participatingMemberIds: string[];

      if (config.memberIds) {
        try {
          const configMemberIds = JSON.parse(config.memberIds) as string[];
          // Filter to only active members
          const activeSet = new Set(activeMembers.map((m) => m.memberId));
          participatingMemberIds = configMemberIds.filter((id) => activeSet.has(id));
        } catch {
          participatingMemberIds = activeMembers.map((m) => m.memberId);
        }
      } else {
        participatingMemberIds = activeMembers.map((m) => m.memberId);
      }

      // Calculate splits
      const splits = calculateSplits(
        config.amount,
        config.splitMode,
        config.customSplits,
        participatingMemberIds,
      );

      // Create auto-generated expense
      const expense = await expenseRepo.create({
        groupId,
        description: `${config.name} — ${formatPeriod(periodStart, periodEnd)}`,
        amount: config.amount,
        currencyCode: group.currencyCode,
        splitType: config.splitMode === "custom" ? "amounts" : "even",
        imageUrl: null,
        createdById: session.user.id,
        payers: [{ memberId: config.payerId, amount: config.amount }],
        splits: splits.map((s) => ({ memberId: s.memberId, amount: s.amount, extraAmount: 0 })),
      });

      // Link expense to billing period
      await billingPeriodRepo.updateExpenseId(billingPeriod.id, expense.id);

      // Create settlements for each non-payer member
      for (const split of splits) {
        if (split.memberId === config.payerId) continue;
        if (split.amount <= 0) continue;

        await settlementRepo.create({
          groupId,
          debtorId: split.memberId,
          creditorId: config.payerId,
          originalAmount: split.amount,
          remainingAmount: split.amount,
        });
      }

      // Notify participating members
      const displayAmount = (config.amount / 100).toFixed(2);
      for (const member of activeMembers) {
        if (!member.userId || member.isOffline) continue;
        if (member.userId === session.user.id) continue;
        if (!participatingMemberIds.includes(member.memberId)) continue;

        await notificationRepo.create({
          userId: member.userId,
          type: NOTIFICATION_TYPES.EXPENSE_ADDED,
          title: `${config.name} — S/${displayAmount}`,
          body: `New billing period in ${group.name}`,
          data: JSON.stringify({
            group_id: groupId,
            config_id: configId,
            billing_period_id: billingPeriod.id,
            expense_id: expense.id,
          }),
        });
      }

      return { billingPeriod, expense };
    }),
  );

function calculatePeriodEnd(start: Date, frequency: string): Date {
  const end = new Date(start);
  switch (frequency) {
    case "weekly":
      end.setDate(end.getDate() + 7);
      break;
    case "biweekly":
      end.setDate(end.getDate() + 14);
      break;
    case "monthly":
      end.setMonth(end.getMonth() + 1);
      break;
    case "yearly":
      end.setFullYear(end.getFullYear() + 1);
      break;
  }
  return end;
}

function calculateSplits(
  totalAmount: number,
  splitMode: string,
  customSplitsJson: string | null,
  memberIds: string[],
): { memberId: string; amount: number }[] {
  if (splitMode === "custom" && customSplitsJson) {
    try {
      const custom = JSON.parse(customSplitsJson) as Record<string, number>;
      return memberIds.map((id) => ({
        memberId: id,
        amount: custom[id] ?? 0,
      }));
    } catch {
      // Fall through to equal split
    }
  }

  const perPerson = Math.floor(totalAmount / memberIds.length);
  const remainder = totalAmount - perPerson * memberIds.length;
  return memberIds.map((id, i) => ({
    memberId: id,
    amount: perPerson + (i < remainder ? 1 : 0),
  }));
}

function formatPeriod(start: Date, end: Date): string {
  const fmt = (d: Date) => d.toLocaleDateString("es-PE", { month: "short", day: "numeric" });
  return `${fmt(start)} - ${fmt(end)}`;
}
