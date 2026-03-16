import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupRepository, GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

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
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);

    const group = await groupRepo.create({
      name: ctx.data.name.trim(),
      description: ctx.data.description?.trim() || null,
      currencyCode: ctx.data.currencyCode || "PEN",
      createdById: userId,
    });

    await memberRepo.addMember(group.id, userId, "admin");

    return { data: group, error: null };
  });
