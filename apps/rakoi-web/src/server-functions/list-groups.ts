import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  BalanceRepository,
  ExpenseRepository,
} from "@rakoi/infra-db/repositories";
import { listGroups as listGroupsUseCase } from "@rakoi/application/groups";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export type { GroupSummary, MemberPreview } from "@rakoi/application/groups";

export const listGroups = createServerFn({ method: "GET" }).handler(
  async (): Promise<{
    data: import("@rakoi/application/groups").GroupSummary[] | null;
    error: { message: string } | null;
  }> => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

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
      return { data: null, error: { message: result.error.message } };
    }

    return { data: result.data, error: null };
  },
);
