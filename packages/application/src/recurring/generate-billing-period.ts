import { Effect } from "effect";
import {
  MemberRepo,
  GroupRepo,
  ExpenseRepo,
  SettlementRepo,
  BillingPeriodRepo,
  RecurringConfigRepo,
  NotificationRepo,
} from "../services";
import { NotMember, InternalError } from "../errors/payment.errors";
import { ConfigNotFound, ConfigInactive } from "../errors/recurring.errors";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import type { BillingPeriod, Expense } from "@rakoi/domain/types";
import {
  calculatePeriodEnd,
  calculateSplits,
  formatPeriod,
  filterParticipatingMembers,
} from "./utils";

export const generateBillingPeriod = (
  configId: string,
  groupId: string,
  actorId: string,
): Effect.Effect<
  { billingPeriod: BillingPeriod; expense: Expense },
  NotMember | ConfigNotFound | ConfigInactive | InternalError,
  | MemberRepo
  | GroupRepo
  | ExpenseRepo
  | SettlementRepo
  | BillingPeriodRepo
  | RecurringConfigRepo
  | NotificationRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const groupRepo = yield* GroupRepo;
    const expenseRepo = yield* ExpenseRepo;
    const settlementRepo = yield* SettlementRepo;
    const billingPeriodRepo = yield* BillingPeriodRepo;
    const configRepo = yield* RecurringConfigRepo;
    const notificationRepo = yield* NotificationRepo;

    yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, actorId),
      catch: () => new InternalError({ operation: "verifyMembership" }),
    }).pipe(Effect.flatMap((m) => (m ? Effect.succeed(m) : Effect.fail(new NotMember()))));

    const config = yield* Effect.tryPromise({
      try: () => configRepo.findById(configId),
      catch: () => new InternalError({ operation: "findConfig" }),
    }).pipe(
      Effect.flatMap((c) =>
        c && c.groupId === groupId
          ? Effect.succeed(c)
          : Effect.fail(new ConfigNotFound({ configId })),
      ),
    );

    if (!config.isActive) {
      return yield* Effect.fail(new ConfigInactive());
    }

    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(groupId),
      catch: () => new InternalError({ operation: "findGroup" }),
    }).pipe(
      Effect.flatMap((g) =>
        g ? Effect.succeed(g) : Effect.fail(new InternalError({ operation: "findGroup" })),
      ),
    );

    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const periodEnd = calculatePeriodEnd(periodStart, config.frequency);

    const billingPeriod = yield* Effect.tryPromise({
      try: () =>
        billingPeriodRepo.create({
          groupId,
          periodStart,
          periodEnd,
          totalAmount: config.amount,
        }),
      catch: () => new InternalError({ operation: "createBillingPeriod" }),
    });

    const activeMembers = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMembers(groupId),
      catch: () => new InternalError({ operation: "getActiveMembers" }),
    });

    const participatingMemberIds = filterParticipatingMembers(config, activeMembers);
    const splits = calculateSplits(
      config.amount,
      config.splitMode,
      config.customSplits,
      participatingMemberIds,
    );

    const expense = yield* Effect.tryPromise({
      try: () =>
        expenseRepo.create({
          groupId,
          description: `${config.name} — ${formatPeriod(periodStart, periodEnd)}`,
          amount: config.amount,
          currencyCode: group.currencyCode,
          splitType: config.splitMode === "custom" ? "amounts" : "even",
          imageUrl: null,
          createdById: actorId,
          payers: [{ memberId: config.payerId, amount: config.amount }],
          splits: splits.map((s) => ({ memberId: s.memberId, amount: s.amount, extraAmount: 0 })),
        }),
      catch: () => new InternalError({ operation: "createExpense" }),
    });

    yield* Effect.tryPromise({
      try: () => billingPeriodRepo.updateExpenseId(billingPeriod.id, expense.id),
      catch: () => new InternalError({ operation: "updateBillingPeriodExpenseId" }),
    });

    yield* Effect.all(
      splits
        .filter((s) => s.memberId !== config.payerId && s.amount > 0)
        .map((s) =>
          Effect.tryPromise({
            try: () =>
              settlementRepo.create({
                groupId,
                debtorId: s.memberId,
                creditorId: config.payerId,
                originalAmount: s.amount,
                remainingAmount: s.amount,
              }),
            catch: () => new InternalError({ operation: "createSettlement" }),
          }),
        ),
      { concurrency: "unbounded" },
    );

    const displayAmount = (config.amount / 100).toFixed(2);
    const notifiableMembers = activeMembers.filter(
      (m) =>
        m.userId &&
        !m.isOffline &&
        m.userId !== actorId &&
        participatingMemberIds.includes(m.memberId),
    );

    yield* Effect.all(
      notifiableMembers.map((member) => {
        const userId = member.userId!;
        return Effect.tryPromise({
          try: () =>
            notificationRepo.create({
              userId,
              type: NOTIFICATION_TYPES.EXPENSE_ADDED,
              title: `${config.name} — S/${displayAmount}`,
              body: `New billing period in ${group.name}`,
              data: JSON.stringify({
                group_id: groupId,
                config_id: configId,
                billing_period_id: billingPeriod.id,
                expense_id: expense.id,
              }),
            }),
          catch: () => new InternalError({ operation: "createNotification" }),
        });
      }),
      { concurrency: "unbounded" },
    );

    return { billingPeriod, expense };
  });
