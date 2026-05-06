import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { FriendshipRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({
  query: z
    .string()
    .min(1, "Query is required")
    .transform((v) => v.trim()),
});

export const searchUsers = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("searchUsers", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const friendshipRepo = new FriendshipRepository(db);
      const results = await friendshipRepo.searchUsers(ctx.data.query, session.user.id);

      return results;
    }),
  );
