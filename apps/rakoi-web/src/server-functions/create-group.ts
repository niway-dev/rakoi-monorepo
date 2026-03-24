import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
} from "@rakoi/infra-db/repositories";
import { generateInviteCode } from "@rakoi/domain/constants";
import { createGroup as createGroupUseCase } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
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
  .handler(
    withErrorHandling("createGroup", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const result = await createGroupUseCase(
        {
          groupRepo: new GroupRepository(db),
          memberRepo: new GroupMemberRepository(db),
        },
        ctx.data,
        session.user.id,
        session.user.name,
      );

      if (result.error) {
        throw Errors.internal(result.error.message);
      }

      // Create the group invite
      const inviteRepo = new GroupInviteRepository(db);
      await inviteRepo.create({
        groupId: result.data.id,
        code: generateInviteCode(),
        createdBy: session.user.id,
      });

      return result.data;
    }),
  );
