/**
 * Migration 001: Settlement Deprecated Columns
 * Date: 2026-03-18
 * Context: Phase 1 (Payment Confirmations) reworked the settlement table.
 *   Old columns: from_member_id, to_member_id, amount, method, note
 *   New columns: debtor_id, creditor_id, original_amount, remaining_amount
 *   method/note moved to rakoi_payment table.
 *
 * This migration:
 *   1. Copies from_member_id → debtor_id, to_member_id → creditor_id
 *   2. Copies amount → original_amount, sets remaining_amount = 0 (old = completed)
 *   3. Creates a confirmed payment record per old settlement
 *
 * Idempotent: safe to run multiple times. Skips rows already migrated.
 * After verification, remove deprecated columns from schema and db:push.
 */

import { sql } from "drizzle-orm";
import type { DatabaseClient } from "../../client";

export async function migrateSettlementColumns(db: DatabaseClient) {
  const results = {
    debtorsMigrated: 0,
    creditorsMigrated: 0,
    amountsMigrated: 0,
    paymentRecordsCreated: 0,
  };

  // Step 1: from_member_id → debtor_id
  const debtorResult = await db.execute(sql`
    UPDATE rakoi_settlement
    SET debtor_id = from_member_id
    WHERE from_member_id IS NOT NULL
      AND (debtor_id IS NULL OR debtor_id = '')
  `);
  results.debtorsMigrated = debtorResult.rowCount ?? 0;

  // Step 2: to_member_id → creditor_id
  const creditorResult = await db.execute(sql`
    UPDATE rakoi_settlement
    SET creditor_id = to_member_id
    WHERE to_member_id IS NOT NULL
      AND (creditor_id IS NULL OR creditor_id = '')
  `);
  results.creditorsMigrated = creditorResult.rowCount ?? 0;

  // Step 3: amount → original_amount + remaining_amount
  // Old settlements were one-click "completed payments": remaining = 0, status = settled
  const amountResult = await db.execute(sql`
    UPDATE rakoi_settlement
    SET
      original_amount = amount,
      remaining_amount = 0,
      overpayment_amount = 0,
      status = 'settled',
      resolved_at = created_at
    WHERE amount IS NOT NULL
      AND (original_amount IS NULL OR original_amount = 0)
  `);
  results.amountsMigrated = amountResult.rowCount ?? 0;

  // Step 4: Create payment records for old settlements
  // Old settlements with method data represent completed payments.
  // Only creates a payment if one doesn't already exist for that settlement.
  const paymentResult = await db.execute(sql`
    INSERT INTO rakoi_payment (
      id, settlement_id, amount, method, status,
      submitted_by, note, submitted_at, confirmed_at,
      created_at, updated_at
    )
    SELECT
      gen_random_uuid(),
      s.id,
      s.amount,
      COALESCE(s.method, 'other'),
      'confirmed',
      s.from_member_id,
      s.note,
      s.created_at,
      s.created_at,
      s.created_at,
      s.created_at
    FROM rakoi_settlement s
    WHERE s.amount IS NOT NULL
      AND s.from_member_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM rakoi_payment p WHERE p.settlement_id = s.id
      )
  `);
  results.paymentRecordsCreated = paymentResult.rowCount ?? 0;

  return results;
}

export async function verifySettlementMigration(db: DatabaseClient) {
  const checks = await Promise.all([
    db.execute(sql`
      SELECT count(*)::int AS count FROM rakoi_settlement
      WHERE from_member_id IS NOT NULL AND debtor_id IS NULL
    `),
    db.execute(sql`
      SELECT count(*)::int AS count FROM rakoi_settlement
      WHERE to_member_id IS NOT NULL AND creditor_id IS NULL
    `),
    db.execute(sql`
      SELECT count(*)::int AS count FROM rakoi_settlement
      WHERE amount IS NOT NULL AND original_amount IS NULL
    `),
    db.execute(sql`
      SELECT count(*)::int AS count FROM rakoi_settlement s
      WHERE s.amount IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM rakoi_payment p WHERE p.settlement_id = s.id)
    `),
  ]);

  return {
    unmigratedDebtors: (checks[0]?.rows[0] as any)?.count ?? -1,
    unmigratedCreditors: (checks[1]?.rows[0] as any)?.count ?? -1,
    unmigratedAmounts: (checks[2]?.rows[0] as any)?.count ?? -1,
    settlementsWithoutPayments: (checks[3]?.rows[0] as any)?.count ?? -1,
    allClear: checks.every((c) => ((c?.rows[0] as any)?.count ?? -1) === 0),
  };
}
