import { createServerFn } from "@tanstack/react-start";
import { eq, sql } from "drizzle-orm";
import { createDatabaseClient } from "@raiko/infra-db/client";
import { groupTable, groupMemberTable } from "@raiko/infra-db/schemas";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export type GroupPreview = {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  currencyCode: string;
  isAlreadyMember: boolean;
};

export const getGroupByInviteCode = createServerFn({ method: "GET" })
  .inputValidator((input: { inviteCode: string }) => {
    if (!input.inviteCode || input.inviteCode.trim().length === 0) {
      throw new Error("Invite code is required");
    }
    return { inviteCode: input.inviteCode.trim().toUpperCase() };
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;

    const [group] = await db
      .select()
      .from(groupTable)
      .where(eq(groupTable.inviteCode, ctx.data.inviteCode))
      .limit(1);

    if (!group) {
      return { data: null, error: { message: "Invalid invite code" } };
    }

    const [memberCountResult] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(groupMemberTable)
      .where(sql`${groupMemberTable.groupId} = ${group.id} AND ${groupMemberTable.leftAt} IS NULL`);

    const [membership] = await db
      .select()
      .from(groupMemberTable)
      .where(
        sql`${groupMemberTable.groupId} = ${group.id} AND ${groupMemberTable.userId} = ${userId} AND ${groupMemberTable.leftAt} IS NULL`,
      )
      .limit(1);

    const preview: GroupPreview = {
      id: group.id,
      name: group.name,
      description: group.description,
      memberCount: memberCountResult?.count ?? 0,
      currencyCode: group.currencyCode,
      isAlreadyMember: !!membership,
    };

    return { data: preview, error: null };
  });
