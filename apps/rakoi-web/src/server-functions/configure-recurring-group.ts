import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  RecurringConfigRepository,
} from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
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
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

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
    if (!membership) return { data: null, error: { message: "Not a member" } };
    if (membership.role !== "admin") {
      return { data: null, error: { message: "Only admins can configure recurring payments" } };
    }

    const activeMembers = await memberRepo.getActiveMembers(groupId);
    const payerExists = activeMembers.some((m) => m.memberId === payerId);
    if (!payerExists) {
      return { data: null, error: { message: "Payer must be an active group member" } };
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

    return { data: config, error: null };
  });

export const updateRecurringConfig = createServerFn({ method: "POST" })
  .inputValidator(
    (input: { configId: string; groupId: string; updates: Record<string, unknown> }) => {
      if (!input.configId) throw new Error("Config ID is required");
      if (!input.groupId) throw new Error("Group ID is required");
      return input;
    },
  )
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);
    const configRepo = new RecurringConfigRepository(db);

    const { configId, groupId, updates } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member" } };
    if (membership.role !== "admin") {
      return { data: null, error: { message: "Only admins can update recurring config" } };
    }

    const config = await configRepo.findById(configId);
    if (!config || config.groupId !== groupId) {
      return { data: null, error: { message: "Config not found" } };
    }

    await configRepo.update(configId, updates as any);

    return { data: { success: true }, error: null };
  });

export const toggleRecurringConfig = createServerFn({ method: "POST" })
  .inputValidator((input: { configId: string; groupId: string; active: boolean }) => {
    if (!input.configId) throw new Error("Config ID is required");
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);
    const configRepo = new RecurringConfigRepository(db);

    const { configId, groupId, active } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member" } };
    if (membership.role !== "admin") {
      return { data: null, error: { message: "Only admins can toggle recurring" } };
    }

    await configRepo.setActive(configId, active);

    return { data: { success: true }, error: null };
  });
