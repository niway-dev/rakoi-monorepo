import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, SettlementRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type CreateSettlementInput = {
  groupId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  status?: string;
  method?: string;
};

export const createSettlement = createServerFn({ method: "POST" })
  .inputValidator((input: CreateSettlementInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.fromMemberId || !input.toMemberId) throw new Error("Both members are required");
    if (input.fromMemberId === input.toMemberId) throw new Error("Cannot settle with yourself");
    if (!input.amount || input.amount <= 0) throw new Error("Amount must be greater than 0");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const memberRepo = new GroupMemberRepository(db);
    const settlementRepo = new SettlementRepository(db);

    const { groupId, fromMemberId, toMemberId, amount, status, method } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { message: "Not a member of this group" } };
    }

    // Verify caller is a party to the settlement
    if (membership.id !== fromMemberId && membership.id !== toMemberId) {
      return {
        data: null,
        error: { message: "You can only create settlements you are a party to" },
      };
    }

    const settlement = await settlementRepo.create({
      groupId,
      fromMemberId,
      toMemberId,
      amount,
      status,
      method,
    });

    return { data: settlement, error: null };
  });
