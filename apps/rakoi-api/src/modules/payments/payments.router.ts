import { implement, ORPCError } from "@orpc/server";
import { Effect, Layer } from "effect";
import { paymentsContract } from "@rakoi/api-contract";
import { logError } from "../../utils/log";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  MemberRepoLive,
  PaymentRepoLive,
  SettlementRepoLive,
  GroupRepoLive,
  NotificationRepoLive,
  ExpenseRepoLive,
} from "@rakoi/infra-db/layers";
import {
  GroupMemberRepository,
  GroupRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import {
  confirmPayment as confirmPaymentUseCase,
  disputePayment as disputePaymentUseCase,
} from "@rakoi/application/payments";
import {
  PaymentNotFound,
  PaymentNotSubmitted,
  SettlementNotFound,
  NotMember,
  NotCreditor,
  SettlementOverpaid,
} from "@rakoi/application/errors";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { formatMoneyForNotification } from "@rakoi/domain/money";
import { authMiddleware } from "../../middleware/auth";
import { env } from "../../env";

const db = createDatabaseClient(env.DATABASE_URL);

const appLayer = Layer.mergeAll(
  MemberRepoLive(db),
  PaymentRepoLive(db),
  SettlementRepoLive(db),
  GroupRepoLive(db),
  NotificationRepoLive(db),
  ExpenseRepoLive(db),
);

const memberRepo = new GroupMemberRepository(db);
const groupRepo = new GroupRepository(db);
const notificationRepo = new NotificationRepository(db);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run<T>(effect: Effect.Effect<T, any, never>): Promise<T> {
  return Effect.runPromise(effect);
}

const impl = implement(paymentsContract).$context<{ headers: Headers }>();

export const paymentsRouter = impl.router({
  confirmPayment: impl.confirmPayment.use(authMiddleware).handler(async ({ input, context }) => {
    const { paymentId } = input;
    const actorId = context.user.id;
    try {
      const result = await run(
        confirmPaymentUseCase(paymentId, actorId).pipe(Effect.provide(appLayer)),
      );
      return { data: { confirmed: result.confirmed }, error: null };
    } catch (e) {
      if (e instanceof PaymentNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Payment not found" });
      }
      if (e instanceof PaymentNotSubmitted) {
        throw new ORPCError("BAD_REQUEST", { message: "Payment is not in submitted status" });
      }
      if (e instanceof SettlementNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Settlement not found" });
      }
      if (e instanceof NotMember || e instanceof NotCreditor) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      if (e instanceof SettlementOverpaid) {
        throw new ORPCError("BAD_REQUEST", { message: "Payment exceeds remaining amount" });
      }
      logError("api:confirmPayment", String(e), { actorId, paymentId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to confirm payment" });
    }
  }),

  disputePayment: impl.disputePayment.use(authMiddleware).handler(async ({ input, context }) => {
    const { paymentId, reason } = input;
    const actorId = context.user.id;
    try {
      const result = await run(
        disputePaymentUseCase(paymentId, reason, actorId).pipe(Effect.provide(appLayer)),
      );
      return { data: { disputed: result.disputed }, error: null };
    } catch (e) {
      if (e instanceof PaymentNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Payment not found" });
      }
      if (e instanceof PaymentNotSubmitted) {
        throw new ORPCError("BAD_REQUEST", { message: "Payment is not in submitted status" });
      }
      if (e instanceof SettlementNotFound) {
        throw new ORPCError("NOT_FOUND", { message: "Settlement not found" });
      }
      if (e instanceof NotMember || e instanceof NotCreditor) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      logError("api:disputePayment", String(e), { actorId, paymentId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to dispute payment" });
    }
  }),

  sendReminder: impl.sendReminder.use(authMiddleware).handler(async ({ input, context }) => {
    const { groupId, debtorMemberId, amount, currency } = input;
    const userId = context.user.id;

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      throw new ORPCError("FORBIDDEN", { message: "Not a member" });
    }

    const group = await groupRepo.findById(groupId);
    const currencyCode = currency ?? group?.currencyCode ?? "PEN";
    const activeMembers = await memberRepo.getActiveMembers(groupId);
    const debtor = activeMembers.find((m) => m.memberId === debtorMemberId);

    if (!debtor || !debtor.userId || debtor.isOffline) {
      throw new ORPCError("BAD_REQUEST", { message: "Cannot send reminder to offline member" });
    }

    const recentReminders = await notificationRepo.findRecentByType(
      [debtor.userId],
      NOTIFICATION_TYPES.SETTLEMENT_REQUEST,
      24 * 60,
    );
    const alreadySent = recentReminders.some((n) => {
      try {
        const parsed = JSON.parse(n.data ?? "{}");
        if (parsed.group_id !== groupId) return false;
        const storedCurrency =
          typeof parsed.currency === "string" && parsed.currency !== ""
            ? parsed.currency
            : (group?.currencyCode ?? "PEN");
        return storedCurrency === currencyCode;
      } catch {
        return false;
      }
    });
    if (alreadySent) {
      throw new ORPCError("TOO_MANY_REQUESTS", {
        message: "Reminder already sent in the last 24 hours",
      });
    }

    const displayAmount = formatMoneyForNotification(amount, currencyCode);

    await notificationRepo.create({
      userId: debtor.userId,
      type: NOTIFICATION_TYPES.SETTLEMENT_REQUEST,
      title: `${context.user.name} reminds you: ${displayAmount}`,
      body: `You owe ${displayAmount} in ${group?.name ?? "a group"}`,
      data: JSON.stringify({
        group_id: groupId,
        amount,
        currency: currencyCode,
        from_member: membership.id,
        to_member: debtorMemberId,
      }),
    });

    return { data: { success: true }, error: null };
  }),
});
