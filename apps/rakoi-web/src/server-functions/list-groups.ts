import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  BalanceRepository,
  ExpenseRepository,
} from "@rakoi/infra-db/repositories";
import { listGroups as listGroupsUseCase } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export type { GroupSummary, MemberPreview } from "@rakoi/application/groups";

export const listGroups = createServerFn({ method: "GET" }).handler(
  withErrorHandling("listGroups", async () => {
    const session = await requireAuth();

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);
    const balanceRepo = new BalanceRepository(db);
    const expenseRepo = new ExpenseRepository(db);

    const result = await listGroupsUseCase(
      { groupRepo, memberRepo, balanceRepo, expenseRepo },
      userId,
    );

    if (result.error) {
      throw Errors.internal("Failed to load groups");
    }

    return result.data;
  }),
);
