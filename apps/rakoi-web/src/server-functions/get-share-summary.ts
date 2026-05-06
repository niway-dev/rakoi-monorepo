import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { ShareSummaryRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { env } from "@/env/server";

export const getShareSummary = createServerFn({ method: "GET" })
  .inputValidator((input: { slug: string }) => {
    if (!input.slug) throw new Error("Slug is required");
    return input;
  })
  .handler(
    withErrorHandling("getShareSummary", async (ctx) => {
      const db = createDatabaseClient(env.DATABASE_URL);
      const shareSummaryRepo = new ShareSummaryRepository(db);

      const summary = await shareSummaryRepo.findBySlug(ctx.data.slug);
      if (!summary) throw Errors.notFound("Summary");

      await shareSummaryRepo.incrementViewCount(summary.id);

      let snapshot;
      try {
        snapshot = JSON.parse(summary.snapshot);
      } catch {
        throw Errors.validation("Invalid summary data");
      }

      return {
        ...snapshot,
        group_id: summary.groupId,
        created_at: summary.createdAt,
        view_count: summary.viewCount + 1,
      };
    }),
  );
