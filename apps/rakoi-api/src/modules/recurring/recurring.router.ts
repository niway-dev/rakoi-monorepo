import { implement, ORPCError } from "@orpc/server";
import { Effect, Layer } from "effect";
import { recurringContract } from "@rakoi/api-contract";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  MemberRepoLive,
  GroupRepoLive,
  RecurringConfigRepoLive,
  BillingPeriodRepoLive,
  ExpenseRepoLive,
  SettlementRepoLive,
  NotificationRepoLive,
} from "@rakoi/infra-db/layers";
import {
  getRecurringConfigs,
  createRecurringConfig,
  toggleRecurringConfig,
  generateBillingPeriod,
  updateRecurringConfig,
} from "@rakoi/application/recurring";
import {
  NotMember,
  NotAdmin,
  PayerNotMember,
  ConfigNotFound,
  ConfigInactive,
} from "@rakoi/application/errors";
import { authMiddleware } from "../../middleware/auth";
import { logError } from "../../utils/log";
import { env } from "../../env";

const db = createDatabaseClient(env.DATABASE_URL);

const appLayer = Layer.mergeAll(
  MemberRepoLive(db),
  GroupRepoLive(db),
  RecurringConfigRepoLive(db),
  BillingPeriodRepoLive(db),
  ExpenseRepoLive(db),
  SettlementRepoLive(db),
  NotificationRepoLive(db),
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run<T>(effect: Effect.Effect<T, any, never>): Promise<T> {
  return Effect.runPromise(effect);
}

const impl = implement(recurringContract).$context<{ headers: Headers }>();

export const recurringRouter = impl.router({
  getRecurringConfigs: impl.getRecurringConfigs
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const { groupId } = input;
      const actorId = context.user.id;
      try {
        const configs = await run(
          getRecurringConfigs(groupId, actorId).pipe(Effect.provide(appLayer)),
        );
        return { data: configs, error: null };
      } catch (e) {
        if (e instanceof NotMember) {
          throw new ORPCError("FORBIDDEN", { message: "Not a member of this group" });
        }
        logError("api:getRecurringConfigs", String(e), { actorId, groupId });
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Failed to load recurring configs",
        });
      }
    }),

  createRecurringConfig: impl.createRecurringConfig
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const { groupId, ...rest } = input;
      const actorId = context.user.id;
      try {
        const config = await run(
          createRecurringConfig({ groupId, ...rest }, actorId).pipe(Effect.provide(appLayer)),
        );
        return { data: config, error: null };
      } catch (e) {
        if (e instanceof NotMember) {
          throw new ORPCError("FORBIDDEN", { message: "Not a member of this group" });
        }
        if (e instanceof NotAdmin) {
          throw new ORPCError("FORBIDDEN", { message: "Only admins can create recurring configs" });
        }
        if (e instanceof PayerNotMember) {
          throw new ORPCError("BAD_REQUEST", { message: "Payer is not an active member" });
        }
        logError("api:createRecurringConfig", String(e), { actorId, groupId });
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Failed to create recurring config",
        });
      }
    }),

  toggleRecurringConfig: impl.toggleRecurringConfig
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const { groupId, configId, active } = input;
      const actorId = context.user.id;
      try {
        const result = await run(
          toggleRecurringConfig({ groupId, configId, active }, actorId).pipe(
            Effect.provide(appLayer),
          ),
        );
        return { data: result, error: null };
      } catch (e) {
        if (e instanceof NotMember) {
          throw new ORPCError("FORBIDDEN", { message: "Not a member of this group" });
        }
        if (e instanceof NotAdmin) {
          throw new ORPCError("FORBIDDEN", { message: "Only admins can toggle recurring configs" });
        }
        if (e instanceof ConfigNotFound) {
          throw new ORPCError("NOT_FOUND", { message: "Recurring config not found" });
        }
        logError("api:toggleRecurringConfig", String(e), { actorId, groupId, configId });
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Failed to toggle recurring config",
        });
      }
    }),

  generateBillingPeriod: impl.generateBillingPeriod
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const { groupId, configId } = input;
      const actorId = context.user.id;
      try {
        const result = await run(
          generateBillingPeriod(configId, groupId, actorId).pipe(Effect.provide(appLayer)),
        );
        return { data: result, error: null };
      } catch (e) {
        if (e instanceof NotMember) {
          throw new ORPCError("FORBIDDEN", { message: "Not a member of this group" });
        }
        if (e instanceof ConfigNotFound) {
          throw new ORPCError("NOT_FOUND", { message: "Recurring config not found" });
        }
        if (e instanceof ConfigInactive) {
          throw new ORPCError("BAD_REQUEST", { message: "Recurring config is inactive" });
        }
        logError("api:generateBillingPeriod", String(e), { actorId, groupId, configId });
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Failed to generate billing period",
        });
      }
    }),

  updateRecurringConfig: impl.updateRecurringConfig
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const { groupId, configId, ...updates } = input;
      const actorId = context.user.id;
      try {
        const result = await run(
          updateRecurringConfig({ groupId, configId, updates }, actorId).pipe(
            Effect.provide(appLayer),
          ),
        );
        return { data: result, error: null };
      } catch (e) {
        if (e instanceof NotMember) {
          throw new ORPCError("FORBIDDEN", { message: "Not a member of this group" });
        }
        if (e instanceof NotAdmin) {
          throw new ORPCError("FORBIDDEN", { message: "Only admins can update recurring configs" });
        }
        if (e instanceof ConfigNotFound) {
          throw new ORPCError("NOT_FOUND", { message: "Recurring config not found" });
        }
        logError("api:updateRecurringConfig", String(e), { actorId, groupId, configId });
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Failed to update recurring config",
        });
      }
    }),
});
