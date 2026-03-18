import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupRepository, GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type ConfigureRecurringGroupInput = {
  groupId: string;
  recurringAmount: number;
  recurringFrequency: string;
  recurringBillingDay: number;
  recurringSplitMode: string;
  recurringCustomSplits?: string;
  recurringPayerId: string;
  recurringStartDate: string;
};

export const configureRecurringGroup = createServerFn({ method: "POST" })
  .inputValidator((input: ConfigureRecurringGroupInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.recurringAmount || input.recurringAmount <= 0)
      throw new Error("Amount must be positive");
    if (!input.recurringFrequency) throw new Error("Frequency is required");
    if (input.recurringBillingDay < 1 || input.recurringBillingDay > 28)
      throw new Error("Billing day must be between 1 and 28");
    if (!input.recurringPayerId) throw new Error("Payer is required");
    if (!input.recurringStartDate) throw new Error("Start date is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);

    const { groupId, ...config } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member" } };

    // Only admins can configure recurring
    if (membership.role !== "admin") {
      return { data: null, error: { message: "Only admins can configure recurring groups" } };
    }

    // Verify payer is an active member
    const activeMembers = await memberRepo.getActiveMembers(groupId);
    const payerExists = activeMembers.some((m) => m.memberId === config.recurringPayerId);
    if (!payerExists) {
      return { data: null, error: { message: "Payer must be an active group member" } };
    }

    await groupRepo.update(groupId, {
      type: "recurring",
      recurringAmount: config.recurringAmount,
      recurringFrequency: config.recurringFrequency,
      recurringBillingDay: config.recurringBillingDay,
      recurringSplitMode: config.recurringSplitMode,
      recurringCustomSplits: config.recurringCustomSplits ?? null,
      recurringPayerId: config.recurringPayerId,
      recurringStartDate: new Date(config.recurringStartDate),
      recurringIsActive: true,
    });

    const group = await groupRepo.findById(groupId);
    return { data: group, error: null };
  });

export const pauseRecurringGroup = createServerFn({ method: "POST" })
  .inputValidator((input: { groupId: string; active: boolean }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);

    const { groupId, active } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member" } };

    if (membership.role !== "admin") {
      return { data: null, error: { message: "Only admins can pause/resume" } };
    }

    await groupRepo.update(groupId, { recurringIsActive: active });

    return { data: { success: true }, error: null };
  });
