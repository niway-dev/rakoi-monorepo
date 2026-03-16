import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupRepository, GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { createGroup as createGroupUseCase } from "@rakoi/application/groups";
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
    const group = await createGroupUseCase(
      {
        groupRepo: new GroupRepository(db),
        memberRepo: new GroupMemberRepository(db),
      },
      ctx.data,
      session.user.id,
    );

    return { data: group, error: null };
  });
