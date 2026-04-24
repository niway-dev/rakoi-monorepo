import { createServerFn } from "@tanstack/react-start";
import { sql } from "drizzle-orm";
import { createDatabaseClient, createTransactionalClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type MergePreviewInput = {
  groupId: string;
  loserMemberId: string;
  winnerMemberId: string;
};

export type MergeCounts = {
  expensePayers: number;
  expenseSplits: number;
  settlementsAsDebtor: number;
  settlementsAsCreditor: number;
  payments: number;
  recurringConfigs: number;
  splitCollisions: number;
  payerCollisions: number;
  selfRefSettlements: number;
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

export async function computeMergePreviewCounts(
  db: ReturnType<typeof createDatabaseClient>,
  loserId: string,
  winnerId: string,
): Promise<MergeCounts> {
  const rows = await db.execute<{
    expense_payers: number;
    expense_splits: number;
    settlements_as_debtor: number;
    settlements_as_creditor: number;
    payments: number;
    recurring_configs: number;
    split_collisions: number;
    payer_collisions: number;
    self_ref_settlements: number;
  }>(sql`
    SELECT
      (SELECT COUNT(*)::int FROM expense_payer WHERE member_id = ${loserId}) AS expense_payers,
      (SELECT COUNT(*)::int FROM expense_split WHERE member_id = ${loserId}) AS expense_splits,
      (SELECT COUNT(*)::int FROM settlement WHERE debtor_id = ${loserId} AND deleted_at IS NULL) AS settlements_as_debtor,
      (SELECT COUNT(*)::int FROM settlement WHERE creditor_id = ${loserId} AND deleted_at IS NULL) AS settlements_as_creditor,
      (SELECT COUNT(*)::int FROM payment WHERE submitted_by = ${loserId} AND deleted_at IS NULL) AS payments,
      (SELECT COUNT(*)::int FROM recurring_config WHERE payer_id = ${loserId}) AS recurring_configs,
      (SELECT COUNT(*)::int FROM expense_split l
         WHERE l.member_id = ${loserId}
           AND EXISTS (SELECT 1 FROM expense_split w WHERE w.expense_id = l.expense_id AND w.member_id = ${winnerId})
      ) AS split_collisions,
      (SELECT COUNT(*)::int FROM expense_payer l
         WHERE l.member_id = ${loserId}
           AND EXISTS (SELECT 1 FROM expense_payer w WHERE w.expense_id = l.expense_id AND w.member_id = ${winnerId})
      ) AS payer_collisions,
      (SELECT COUNT(*)::int FROM settlement
         WHERE ((debtor_id = ${loserId} AND creditor_id = ${winnerId})
             OR (debtor_id = ${winnerId} AND creditor_id = ${loserId}))
           AND deleted_at IS NULL
      ) AS self_ref_settlements
  `);

  const row =
    (rows as unknown as { rows?: Array<Record<string, number>> }).rows?.[0] ??
    (Array.isArray(rows) ? (rows[0] as Record<string, number> | undefined) : undefined);

  return {
    expensePayers: Number(row?.expense_payers ?? 0),
    expenseSplits: Number(row?.expense_splits ?? 0),
    settlementsAsDebtor: Number(row?.settlements_as_debtor ?? 0),
    settlementsAsCreditor: Number(row?.settlements_as_creditor ?? 0),
    payments: Number(row?.payments ?? 0),
    recurringConfigs: Number(row?.recurring_configs ?? 0),
    splitCollisions: Number(row?.split_collisions ?? 0),
    payerCollisions: Number(row?.payer_collisions ?? 0),
    selfRefSettlements: Number(row?.self_ref_settlements ?? 0),
  };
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

/**
 * Executes the merge inside a PG transaction (via neon-serverless, since neon-http
 * does not support transactions). The caller must already be authorized.
 */
export async function executeMerge(
  databaseUrl: string,
  groupId: string,
  loserId: string,
  winnerId: string,
) {
  const { db: txDb, pool } = createTransactionalClient(databaseUrl);
  try {
    return await txDb.transaction(async (tx) => {
      // 1. expense_split: transfer non-colliding, then consolidate amounts on collisions, then delete loser.
      await tx.execute(sql`
      UPDATE expense_split
      SET member_id = ${winnerId}
      WHERE member_id = ${loserId}
        AND NOT EXISTS (
          SELECT 1 FROM expense_split w
          WHERE w.expense_id = expense_split.expense_id AND w.member_id = ${winnerId}
        )
    `);
      await tx.execute(sql`
      UPDATE expense_split w
      SET amount = w.amount + l.amount,
          extra_amount = w.extra_amount + l.extra_amount
      FROM expense_split l
      WHERE w.member_id = ${winnerId}
        AND l.member_id = ${loserId}
        AND w.expense_id = l.expense_id
    `);
      await tx.execute(sql`DELETE FROM expense_split WHERE member_id = ${loserId}`);

      // 2. expense_payer: same pattern.
      await tx.execute(sql`
      UPDATE expense_payer
      SET member_id = ${winnerId}
      WHERE member_id = ${loserId}
        AND NOT EXISTS (
          SELECT 1 FROM expense_payer w
          WHERE w.expense_id = expense_payer.expense_id AND w.member_id = ${winnerId}
        )
    `);
      await tx.execute(sql`
      UPDATE expense_payer w
      SET amount = w.amount + l.amount
      FROM expense_payer l
      WHERE w.member_id = ${winnerId}
        AND l.member_id = ${loserId}
        AND w.expense_id = l.expense_id
    `);
      await tx.execute(sql`DELETE FROM expense_payer WHERE member_id = ${loserId}`);

      // 3. settlement: reassign debtor/creditor; delete self-refs introduced by the merge.
      await tx.execute(
        sql`UPDATE settlement SET debtor_id = ${winnerId} WHERE debtor_id = ${loserId}`,
      );
      await tx.execute(
        sql`UPDATE settlement SET creditor_id = ${winnerId} WHERE creditor_id = ${loserId}`,
      );
      await tx.execute(
        sql`DELETE FROM settlement WHERE debtor_id = ${winnerId} AND creditor_id = ${winnerId}`,
      );

      // 4. payment.submitted_by (payments attached to self-ref settlements are already cascaded).
      await tx.execute(
        sql`UPDATE payment SET submitted_by = ${winnerId} WHERE submitted_by = ${loserId}`,
      );

      // 5. recurring_config.payer_id. Also patch member_ids JSON array if it referenced the loser.
      await tx.execute(
        sql`UPDATE recurring_config SET payer_id = ${winnerId} WHERE payer_id = ${loserId}`,
      );
      const rcRowsRaw = await tx.execute<{ id: string; member_ids: string | null }>(sql`
      SELECT id, member_ids FROM recurring_config
      WHERE group_id = ${groupId} AND member_ids IS NOT NULL AND member_ids LIKE ${`%${loserId}%`}
    `);
      const rcRows =
        (rcRowsRaw as unknown as { rows?: Array<{ id: string; member_ids: string | null }> })
          .rows ??
        (Array.isArray(rcRowsRaw)
          ? (rcRowsRaw as unknown as Array<{ id: string; member_ids: string | null }>)
          : []);
      for (const row of rcRows) {
        if (!row.member_ids) continue;
        try {
          const parsed = JSON.parse(row.member_ids);
          if (!Array.isArray(parsed)) continue;
          const replaced = parsed.map((id) => (id === loserId ? winnerId : id));
          const deduped = Array.from(new Set(replaced));
          await tx.execute(
            sql`UPDATE recurring_config SET member_ids = ${JSON.stringify(deduped)} WHERE id = ${row.id}`,
          );
        } catch {
          // If member_ids is malformed JSON, skip — not our problem to fix here.
        }
      }

      // 6. Delete the loser member row. FKs to it should all be gone by now.
      await tx.execute(sql`DELETE FROM group_member WHERE id = ${loserId}`);
    });
  } finally {
    await pool.end();
  }
}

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
