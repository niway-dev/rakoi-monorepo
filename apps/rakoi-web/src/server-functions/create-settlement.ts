import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, SettlementRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";
import { createSettlement as createSettlementUseCase } from "@rakoi/application/settlements";

type CreateSettlementInput = {
  groupId: string;
  debtorId: string;
  creditorId: string;
  amount: number;
};

export const createSettlement = createServerFn({ method: "POST" })
  .inputValidator((input: CreateSettlementInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.debtorId || !input.creditorId) throw new Error("Both members are required");
    if (input.debtorId === input.creditorId) throw new Error("Cannot settle with yourself");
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

    const { groupId, debtorId, creditorId, amount } = ctx.data;

    const result = await createSettlementUseCase(
      { memberRepo, settlementRepo },
      { groupId, debtorId, creditorId, amount },
      userId,
    );

    if (result.error) {
      const messages: Record<string, string> = {
        SELF_SETTLEMENT: "Cannot settle with yourself",
        NOT_MEMBER: "Not a member of this group",
        NOT_PARTY: "You can only create settlements you are a party to",
      };
      return {
        data: null,
        error: { message: messages[result.error.code] ?? result.error.message },
      };
    }

    return { data: result.data, error: null };
  });
