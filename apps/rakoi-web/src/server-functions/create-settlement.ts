import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, SettlementRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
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
  .handler(
    withErrorHandling("createSettlement", async (ctx) => {
      const session = await requireAuth();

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
        switch (result.error.code) {
          case "SELF_SETTLEMENT":
            throw Errors.validation("Cannot settle with yourself");
          case "NOT_MEMBER":
            throw Errors.forbidden("Not a member of this group");
          case "NOT_PARTY":
            throw Errors.forbidden("You can only create settlements you are a party to");
          default:
            throw Errors.internal(result.error.message);
        }
      }

      return result.data;
    }),
  );
