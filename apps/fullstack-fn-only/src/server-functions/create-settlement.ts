import { createServerFn } from "@tanstack/react-start";
import { sql } from "drizzle-orm";
import { createDatabaseClient } from "@raiko/infra-db/client";
import { groupMemberTable, settlementTable } from "@raiko/infra-db/schemas";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type CreateSettlementInput = {
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
};

export const createSettlement = createServerFn({ method: "POST" })
  .inputValidator((input: CreateSettlementInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.fromUserId || !input.toUserId) throw new Error("Both users are required");
    if (input.fromUserId === input.toUserId) throw new Error("Cannot settle with yourself");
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
    const { groupId, fromUserId, toUserId, amount } = ctx.data;

    // Verify user is a member
    const [membership] = await db
      .select()
      .from(groupMemberTable)
      .where(
        sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.userId} = ${userId} AND ${groupMemberTable.leftAt} IS NULL`,
      )
      .limit(1);

    if (!membership) {
      return { data: null, error: { message: "Not a member of this group" } };
    }

    const [settlement] = await db
      .insert(settlementTable)
      .values({
        groupId,
        fromUserId,
        toUserId,
        amount,
      })
      .returning();

    return { data: settlement, error: null };
  });
