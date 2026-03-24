import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  RecurringConfigRepository,
} from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type CreateRecurringConfigInput = {
  groupId: string;
  name: string;
  amount: number;
  frequency: string;
  billingDay: number;
  splitMode: string;
  customSplits?: string;
  payerId: string;
  memberIds?: string[];
  startDate: string;
};

export const createRecurringConfig = createServerFn({ method: "POST" })
  .inputValidator((input: CreateRecurringConfigInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.name) throw new Error("Name is required");
    if (!input.amount || input.amount <= 0) throw new Error("Amount must be positive");
    if (!input.frequency) throw new Error("Frequency is required");
    if (input.billingDay < 1 || input.billingDay > 28)
      throw new Error("Billing day must be between 1 and 28");
    if (!input.payerId) throw new Error("Payer is required");
    if (!input.startDate) throw new Error("Start date is required");
    return input;
  })
  .handler(
    withErrorHandling("createRecurringConfig", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const groupRepo = new GroupRepository(db);
      const memberRepo = new GroupMemberRepository(db);
      const configRepo = new RecurringConfigRepository(db);

      const {
        groupId,
        name,
        amount,
        frequency,
        billingDay,
        splitMode,
        customSplits,
        payerId,
        memberIds,
        startDate,
      } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member");
      if (membership.role !== "admin") {
        throw Errors.forbidden("Only admins can configure recurring payments");
      }

      const activeMembers = await memberRepo.getActiveMembers(groupId);
      const payerExists = activeMembers.some((m) => m.memberId === payerId);
      if (!payerExists) {
        throw Errors.validation("Payer must be an active group member");
      }

      // Mark group as recurring if not already
      const group = await groupRepo.findById(groupId);
      if (group && group.type !== "recurring") {
        await groupRepo.update(groupId, { type: "recurring" });
      }

      const config = await configRepo.create({
        groupId,
        name,
        amount,
        frequency,
        billingDay,
        splitMode,
        customSplits: customSplits ?? null,
        payerId,
        memberIds: memberIds ? JSON.stringify(memberIds) : null,
        startDate: new Date(startDate),
      });

      return config;
    }),
  );

export const updateRecurringConfig = createServerFn({ method: "POST" })
  .inputValidator(
    (input: { configId: string; groupId: string; updates: Record<string, unknown> }) => {
      if (!input.configId) throw new Error("Config ID is required");
      if (!input.groupId) throw new Error("Group ID is required");
      return input;
    },
  )
  .handler(
    withErrorHandling("updateRecurringConfig", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const configRepo = new RecurringConfigRepository(db);

      const { configId, groupId, updates } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member");
      if (membership.role !== "admin") {
        throw Errors.forbidden("Only admins can update recurring config");
      }

      const config = await configRepo.findById(configId);
      if (!config || config.groupId !== groupId) {
        throw Errors.notFound("Config");
      }

      await configRepo.update(configId, updates as any);

      return { success: true };
    }),
  );

export const toggleRecurringConfig = createServerFn({ method: "POST" })
  .inputValidator((input: { configId: string; groupId: string; active: boolean }) => {
    if (!input.configId) throw new Error("Config ID is required");
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(
    withErrorHandling("toggleRecurringConfig", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const configRepo = new RecurringConfigRepository(db);

      const { configId, groupId, active } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member");
      if (membership.role !== "admin") {
        throw Errors.forbidden("Only admins can toggle recurring");
      }

      await configRepo.setActive(configId, active);

      return { success: true };
    }),
  );
