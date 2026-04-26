import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";
import {
  computeMergePreviewCounts,
  executeMerge,
  type MergeCounts,
} from "@/lib/server/member-merge";

type MergePreviewInput = {
  groupId: string;
  loserMemberId: string;
  winnerMemberId: string;
};

export type MergePreview = {
  groupId: string;
  loser: { id: string; displayName: string; isOffline: boolean; hasUser: boolean };
  winner: { id: string; displayName: string; isOffline: boolean; hasUser: boolean };
  counts: MergeCounts;
};

async function assertAdmin(
  db: ReturnType<typeof createDatabaseClient>,
  groupId: string,
  userId: string,
) {
  const memberRepo = new GroupMemberRepository(db);
  const membership = await memberRepo.verifyActiveMembership(groupId, userId);
  if (!membership) throw Errors.forbidden("Not a member of this group");
  if (membership.role !== "admin") throw Errors.forbidden("Only admins can merge members");
  return membership;
}

async function loadPair(
  db: ReturnType<typeof createDatabaseClient>,
  groupId: string,
  loserMemberId: string,
  winnerMemberId: string,
) {
  if (loserMemberId === winnerMemberId) {
    throw Errors.validation("Cannot merge a member into itself");
  }
  const memberRepo = new GroupMemberRepository(db);
  const [loser, winner] = await Promise.all([
    memberRepo.findById(loserMemberId),
    memberRepo.findById(winnerMemberId),
  ]);
  if (!loser || loser.groupId !== groupId) throw Errors.notFound("Source member");
  if (!winner || winner.groupId !== groupId) throw Errors.notFound("Target member");
  if (loser.leftAt || winner.leftAt) throw Errors.validation("Cannot merge a removed member");
  return { loser, winner };
}

export const getMergePreview = createServerFn({ method: "GET" })
  .inputValidator((input: MergePreviewInput) => {
    if (!input.groupId) throw new Error("groupId is required");
    if (!input.loserMemberId) throw new Error("loserMemberId is required");
    if (!input.winnerMemberId) throw new Error("winnerMemberId is required");
    return input;
  })
  .handler(
    withErrorHandling("getMergePreview", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const { groupId, loserMemberId, winnerMemberId } = ctx.data;

      await assertAdmin(db, groupId, session.user.id);
      const { loser, winner } = await loadPair(db, groupId, loserMemberId, winnerMemberId);
      const counts = await computeMergePreviewCounts(db, loser.id, winner.id);

      const preview: MergePreview = {
        groupId,
        loser: {
          id: loser.id,
          displayName: loser.displayName,
          isOffline: loser.isOffline,
          hasUser: loser.userId !== null,
        },
        winner: {
          id: winner.id,
          displayName: winner.displayName,
          isOffline: winner.isOffline,
          hasUser: winner.userId !== null,
        },
        counts,
      };

      return preview;
    }),
  );

export const mergeMembers = createServerFn({ method: "POST" })
  .inputValidator((input: MergePreviewInput) => {
    if (!input.groupId) throw new Error("groupId is required");
    if (!input.loserMemberId) throw new Error("loserMemberId is required");
    if (!input.winnerMemberId) throw new Error("winnerMemberId is required");
    return input;
  })
  .handler(
    withErrorHandling("mergeMembers", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const { groupId, loserMemberId, winnerMemberId } = ctx.data;

      await assertAdmin(db, groupId, session.user.id);
      const { loser, winner } = await loadPair(db, groupId, loserMemberId, winnerMemberId);
      const counts = await computeMergePreviewCounts(db, loser.id, winner.id);

      await executeMerge(env.DATABASE_URL, groupId, loser.id, winner.id);

      return {
        groupId,
        loserId: loser.id,
        winnerId: winner.id,
        counts,
      };
    }),
  );
