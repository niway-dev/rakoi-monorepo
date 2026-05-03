import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { listGroups as listGroupsUseCase } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

export type { GroupSummary, MemberPreview } from "@rakoi/application/groups";

export const listGroups = createServerFn({ method: "GET" }).handler(
  withErrorHandling("listGroups", async () => {
    const session = await requireAuth();
    const db = createDatabaseClient(env.DATABASE_URL);
    return runUseCase(listGroupsUseCase(session.user.id).pipe(Effect.provide(createAppLayer(db))));
  }),
);
