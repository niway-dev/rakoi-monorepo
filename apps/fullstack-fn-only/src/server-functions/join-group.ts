import { createServerFn } from "@tanstack/react-start";
import { eq, and } from "drizzle-orm";
import { createDatabaseClient } from "@raiko/infra-db/client";
import { groupTable, groupMemberTable } from "@raiko/infra-db/schemas";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const joinGroup = createServerFn({ method: "POST" })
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

    // Find group by invite code
    const [group] = await db
      .select()
      .from(groupTable)
      .where(eq(groupTable.inviteCode, ctx.data.inviteCode))
      .limit(1);

    if (!group) {
      return { data: null, error: { message: "Invalid invite code" } };
    }

    // Check if already a member
    const [existing] = await db
      .select()
      .from(groupMemberTable)
      .where(and(eq(groupMemberTable.groupId, group.id), eq(groupMemberTable.userId, userId)))
      .limit(1);

    if (existing && !existing.leftAt) {
      return { data: { groupId: group.id, groupName: group.name }, error: null };
    }

    // If they left before, rejoin by clearing leftAt
    if (existing && existing.leftAt) {
      await db
        .update(groupMemberTable)
        .set({ leftAt: null })
        .where(eq(groupMemberTable.id, existing.id));
    } else {
      await db.insert(groupMemberTable).values({
        groupId: group.id,
        userId,
        role: "member",
      });
    }

    return { data: { groupId: group.id, groupName: group.name }, error: null };
  });
