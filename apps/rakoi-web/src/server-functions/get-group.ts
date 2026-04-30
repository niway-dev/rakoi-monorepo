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
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

// Re-export types from application so existing consumers don't break
export type { GroupDetail, GroupMember } from "@rakoi/application/groups";

export const getGroup = createServerFn({ method: "GET" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(
    withErrorHandling("getGroup", async (ctx) => {
      const session = await requireAuth();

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
        switch (result.error.code) {
          case "NOT_MEMBER":
            throw Errors.forbidden("This group is private. Ask a member for an invite link.");
          case "GROUP_NOT_FOUND":
            throw Errors.notFound("Group");
          case "INTERNAL_ERROR":
          default:
            throw Errors.internal(result.error.message);
        }
      }

      return result.data;
    }),
  );
