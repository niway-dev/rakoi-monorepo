import { sql } from "drizzle-orm";
import { createDatabaseClient, createTransactionalClient } from "@rakoi/infra-db/client";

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
      (SELECT COUNT(*)::int FROM rakoi_expense_payer WHERE member_id = ${loserId}) AS expense_payers,
      (SELECT COUNT(*)::int FROM rakoi_expense_split WHERE member_id = ${loserId}) AS expense_splits,
      (SELECT COUNT(*)::int FROM rakoi_settlement WHERE debtor_id = ${loserId} AND deleted_at IS NULL) AS settlements_as_debtor,
      (SELECT COUNT(*)::int FROM rakoi_settlement WHERE creditor_id = ${loserId} AND deleted_at IS NULL) AS settlements_as_creditor,
      (SELECT COUNT(*)::int FROM rakoi_payment WHERE submitted_by = ${loserId} AND deleted_at IS NULL) AS payments,
      (SELECT COUNT(*)::int FROM rakoi_recurring_config WHERE payer_id = ${loserId}) AS recurring_configs,
      (SELECT COUNT(*)::int FROM rakoi_expense_split l
         WHERE l.member_id = ${loserId}
           AND EXISTS (SELECT 1 FROM rakoi_expense_split w WHERE w.expense_id = l.expense_id AND w.member_id = ${winnerId})
      ) AS split_collisions,
      (SELECT COUNT(*)::int FROM rakoi_expense_payer l
         WHERE l.member_id = ${loserId}
           AND EXISTS (SELECT 1 FROM rakoi_expense_payer w WHERE w.expense_id = l.expense_id AND w.member_id = ${winnerId})
      ) AS payer_collisions,
      (SELECT COUNT(*)::int FROM rakoi_settlement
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
      // 1. rakoi_expense_split: transfer non-colliding, then consolidate amounts on collisions, then delete loser.
      await tx.execute(sql`
      UPDATE rakoi_expense_split
      SET member_id = ${winnerId}
      WHERE member_id = ${loserId}
        AND NOT EXISTS (
          SELECT 1 FROM rakoi_expense_split w
          WHERE w.expense_id = rakoi_expense_split.expense_id AND w.member_id = ${winnerId}
        )
    `);
      await tx.execute(sql`
      UPDATE rakoi_expense_split w
      SET amount = w.amount + l.amount,
          extra_amount = w.extra_amount + l.extra_amount
      FROM rakoi_expense_split l
      WHERE w.member_id = ${winnerId}
        AND l.member_id = ${loserId}
        AND w.expense_id = l.expense_id
    `);
      await tx.execute(sql`DELETE FROM rakoi_expense_split WHERE member_id = ${loserId}`);

      // 2. rakoi_expense_payer: same pattern.
      await tx.execute(sql`
      UPDATE rakoi_expense_payer
      SET member_id = ${winnerId}
      WHERE member_id = ${loserId}
        AND NOT EXISTS (
          SELECT 1 FROM rakoi_expense_payer w
          WHERE w.expense_id = rakoi_expense_payer.expense_id AND w.member_id = ${winnerId}
        )
    `);
      await tx.execute(sql`
      UPDATE rakoi_expense_payer w
      SET amount = w.amount + l.amount
      FROM rakoi_expense_payer l
      WHERE w.member_id = ${winnerId}
        AND l.member_id = ${loserId}
        AND w.expense_id = l.expense_id
    `);
      await tx.execute(sql`DELETE FROM rakoi_expense_payer WHERE member_id = ${loserId}`);

      // 3. settlement: reassign debtor/creditor; delete self-refs introduced by the merge.
      await tx.execute(
        sql`UPDATE rakoi_settlement SET debtor_id = ${winnerId} WHERE debtor_id = ${loserId}`,
      );
      await tx.execute(
        sql`UPDATE rakoi_settlement SET creditor_id = ${winnerId} WHERE creditor_id = ${loserId}`,
      );
      await tx.execute(
        sql`DELETE FROM rakoi_settlement WHERE debtor_id = ${winnerId} AND creditor_id = ${winnerId}`,
      );

      // 4. payment.submitted_by (payments attached to self-ref settlements are already cascaded).
      await tx.execute(
        sql`UPDATE rakoi_payment SET submitted_by = ${winnerId} WHERE submitted_by = ${loserId}`,
      );

      // 5. recurring_config.payer_id. Also patch member_ids JSON array if it referenced the loser.
      await tx.execute(
        sql`UPDATE rakoi_recurring_config SET payer_id = ${winnerId} WHERE payer_id = ${loserId}`,
      );
      const rcRowsRaw = await tx.execute<{ id: string; member_ids: string | null }>(sql`
      SELECT id, member_ids FROM rakoi_recurring_config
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
            sql`UPDATE rakoi_recurring_config SET member_ids = ${JSON.stringify(deduped)} WHERE id = ${row.id}`,
          );
        } catch {
          // If member_ids is malformed JSON, skip — not our problem to fix here.
        }
      }

      // 6. Delete the loser member row. FKs to it should all be gone by now.
      await tx.execute(sql`DELETE FROM rakoi_group_member WHERE id = ${loserId}`);
    });
  } finally {
    await pool.end();
  }
}
