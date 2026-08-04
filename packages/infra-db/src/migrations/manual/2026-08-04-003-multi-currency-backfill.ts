/**
 * Migration 003: Multi-currency backfill (doc 03)
 * Date: 2026-08-04
 * Context: Fase 1b adds `groups.base_currency` and
 *   `settlements.{from_currency,to_currency,rate,rate_source}` as nullable/
 *   defaulted columns. Existing groups are mono-currency de facto, so:
 *     - group.base_currency  = group.currency_code
 *     - settlement.from/to_currency = the group's currency_code
 *   `rate` stays NULL (same-currency = implicit 1).
 *
 * After this backfill verifies clean, a follow-up migration can set
 * from_currency/to_currency NOT NULL (add-nullable → backfill → set-not-null).
 *
 * Idempotent: safe to run multiple times (only touches rows still needing it).
 */

import { sql } from "drizzle-orm";
import type { DatabaseClient } from "../../client";

export async function migrateMultiCurrencyBackfill(db: DatabaseClient) {
  const results = { groupsBackfilled: 0, settlementsBackfilled: 0 };

  // Step 1: group.base_currency = group.currency_code (de-facto currency)
  const groupResult = await db.execute(sql`
    UPDATE rakoi_group
    SET base_currency = currency_code
    WHERE base_currency IS DISTINCT FROM currency_code
  `);
  results.groupsBackfilled = groupResult.rowCount ?? 0;

  // Step 2: settlement.from/to_currency = owning group's currency_code
  const settlementResult = await db.execute(sql`
    UPDATE rakoi_settlement s
    SET from_currency = g.currency_code,
        to_currency = g.currency_code
    FROM rakoi_group g
    WHERE s.group_id = g.id
      AND (s.from_currency IS NULL OR s.to_currency IS NULL)
  `);
  results.settlementsBackfilled = settlementResult.rowCount ?? 0;

  return results;
}

export async function verifyMultiCurrencyBackfill(db: DatabaseClient) {
  const checks = await Promise.all([
    db.execute(sql`
      SELECT count(*)::int AS count FROM rakoi_group
      WHERE base_currency IS DISTINCT FROM currency_code
    `),
    db.execute(sql`
      SELECT count(*)::int AS count FROM rakoi_settlement
      WHERE from_currency IS NULL OR to_currency IS NULL
    `),
  ]);

  const groupsUnmigrated = (checks[0]?.rows[0] as { count?: number })?.count ?? -1;
  const settlementsUnmigrated = (checks[1]?.rows[0] as { count?: number })?.count ?? -1;

  return {
    groupsUnmigrated,
    settlementsUnmigrated,
    allClear: groupsUnmigrated === 0 && settlementsUnmigrated === 0,
  };
}
