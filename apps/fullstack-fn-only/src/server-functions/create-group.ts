import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@raiko/infra-db/client";
import { groupTable, groupMemberTable } from "@raiko/infra-db/schemas";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

type CreateGroupInput = {
  name: string;
  description?: string;
  currencyCode?: string;
};

export const createGroup = createServerFn({ method: "POST" })
  .inputValidator((input: CreateGroupInput) => {
    if (!input.name || input.name.trim().length === 0) {
      throw new Error("Name is required");
    }
    if (input.name.length > 100) {
      throw new Error("Name must be 100 characters or less");
    }
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;

    const [group] = await db
      .insert(groupTable)
      .values({
        name: ctx.data.name.trim(),
        description: ctx.data.description?.trim() || null,
        currencyCode: ctx.data.currencyCode || "PEN",
        inviteCode: generateInviteCode(),
        createdById: userId,
      })
      .returning();

    // Add creator as admin member
    await db.insert(groupMemberTable).values({
      groupId: group!.id,
      userId,
      role: "admin",
    });

    return { data: group, error: null };
  });
