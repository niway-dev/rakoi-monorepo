import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  SettlementRepository,
  BillingPeriodRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type GenerateBillingPeriodInput = {
  groupId: string;
};

export const generateBillingPeriod = createServerFn({ method: "POST" })
  .inputValidator((input: GenerateBillingPeriodInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);
    const expenseRepo = new ExpenseRepository(db);
    const settlementRepo = new SettlementRepository(db);
    const billingPeriodRepo = new BillingPeriodRepository(db);
    const notificationRepo = new NotificationRepository(db);

    const { groupId } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member" } };

    const group = await groupRepo.findById(groupId);
    if (!group) return { data: null, error: { message: "Group not found" } };
    if (group.type !== "recurring") {
      return { data: null, error: { message: "Group is not recurring" } };
    }
    if (!group.recurringIsActive) {
      return { data: null, error: { message: "Recurring is paused" } };
    }
    if (!group.recurringAmount || !group.recurringFrequency || !group.recurringPayerId) {
      return { data: null, error: { message: "Recurring configuration incomplete" } };
    }

    // Calculate period start/end
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const periodEnd = calculatePeriodEnd(periodStart, group.recurringFrequency);

    // Create billing period
    const billingPeriod = await billingPeriodRepo.create({
      groupId,
      periodStart,
      periodEnd,
      totalAmount: group.recurringAmount,
    });

    // Create auto-generated expense
    const activeMembers = await memberRepo.getActiveMembers(groupId);
    const splits = calculateSplits(
      group.recurringAmount,
      group.recurringSplitMode ?? "equal",
      group.recurringCustomSplits,
      activeMembers.map((m) => m.memberId),
      group.recurringPayerId,
    );

    const expense = await expenseRepo.create({
      groupId,
      description: `Recurring — ${formatPeriod(periodStart, periodEnd)}`,
      amount: group.recurringAmount,
      currencyCode: group.currencyCode,
      splitType: group.recurringSplitMode === "custom" ? "amounts" : "even",
      imageUrl: null,
      createdById: session.user.id,
      payers: [{ memberId: group.recurringPayerId, amount: group.recurringAmount }],
      splits: splits.map((s) => ({ memberId: s.memberId, amount: s.amount, extraAmount: 0 })),
    });

    // Link expense to billing period
    await billingPeriodRepo.updateExpenseId(billingPeriod.id, expense.id);

    // Create settlements for each member who owes the payer
    for (const split of splits) {
      if (split.memberId === group.recurringPayerId) continue;
      if (split.amount <= 0) continue;

      await settlementRepo.create({
        groupId,
        debtorId: split.memberId,
        creditorId: group.recurringPayerId,
        originalAmount: split.amount,
        remainingAmount: split.amount,
      });
    }

    // Notify all members
    const displayAmount = (group.recurringAmount / 100).toFixed(2);

    for (const member of activeMembers) {
      if (!member.userId || member.isOffline) continue;
      if (member.userId === session.user.id) continue;

      await notificationRepo.create({
        userId: member.userId,
        type: NOTIFICATION_TYPES.EXPENSE_ADDED,
        title: `New billing period in ${group.name}`,
        body: `S/${displayAmount} — ${formatPeriod(periodStart, periodEnd)}`,
        data: JSON.stringify({
          group_id: groupId,
          billing_period_id: billingPeriod.id,
          expense_id: expense.id,
        }),
      });
    }

    return { data: { billingPeriod, expense }, error: null };
  });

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
  _payerId: string,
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

  // Equal split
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
