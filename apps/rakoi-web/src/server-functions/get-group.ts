import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
  ExpenseRepository,
  BalanceRepository,
} from "@rakoi/infra-db/repositories";
import { getGroupDetail } from "@rakoi/application/groups";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

// Re-export types from application so existing consumers don't break
export type { GroupDetail, GroupMember, RecentExpense } from "@rakoi/application/groups";

export const getGroup = createServerFn({ method: "GET" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const { groupId } = ctx.data;

    const result = await getGroupDetail(
      {
        groupRepo: new GroupRepository(db),
        memberRepo: new GroupMemberRepository(db),
        balanceRepo: new BalanceRepository(db),
        expenseRepo: new ExpenseRepository(db),
        inviteRepo: new GroupInviteRepository(db),
      },
      groupId,
      userId,
    );

    if (result.error) {
      return { data: null, error: { message: "Not found" } };
    }

    return { data: result.data, error: null };
  });
