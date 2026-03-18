/**
 * Migration 002: Group Recurring Fields → recurring_config Table
 * Date: 2026-03-18
 * Context: Phase 2 (Recurring Groups) initially added recurring_* fields
 *   directly on the group table. Later refactored to a separate
 *   recurring_config table to support multiple configs per group.
 *
 * This migration:
 *   1. Creates a recurring_config row for each group that has recurring data
 *      in the deprecated group columns
 *
 * Idempotent: skips groups that already have a recurring_config entry.
 * After verification, remove deprecated columns from schema and db:push.
 */

import { sql } from "drizzle-orm";
import type { DatabaseClient } from "../../client";

export async function migrateGroupRecurringFields(db: DatabaseClient) {
  const result = await db.execute(sql`
    INSERT INTO rakoi_recurring_config (
      id, group_id, name, amount, frequency,
      billing_day, split_mode, custom_splits,
      payer_id, start_date, is_active,
      created_at, updated_at
    )
    SELECT
      gen_random_uuid(),
      g.id,
      g.name || ' (migrated)',
      g.recurring_amount,
      g.recurring_frequency,
      g.recurring_billing_day,
      COALESCE(g.recurring_split_mode, 'equal'),
      g.recurring_custom_splits,
      g.recurring_payer_id,
      COALESCE(g.recurring_start_date, NOW()),
      COALESCE(g.recurring_is_active, true),
      NOW(),
      NOW()
    FROM rakoi_group g
    WHERE g.recurring_amount IS NOT NULL
      AND g.recurring_payer_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM rakoi_recurring_config rc WHERE rc.group_id = g.id
      )
  `);

  return {
    configsCreated: result.rowCount ?? 0,
  };
}

export async function verifyGroupRecurringMigration(db: DatabaseClient) {
  const check = await db.execute(sql`
    SELECT count(*)::int AS count FROM rakoi_group g
    WHERE g.recurring_amount IS NOT NULL
      AND g.recurring_payer_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM rakoi_recurring_config rc WHERE rc.group_id = g.id
      )
  `);

  return {
    unmigratedGroups: (check?.rows[0] as any)?.count ?? -1,
    allClear: ((check?.rows[0] as any)?.count ?? -1) === 0,
  };
}
