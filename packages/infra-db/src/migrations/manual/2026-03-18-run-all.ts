/**
 * Run All Manual Migrations
 *
 * Usage:
 *   DATABASE_URL="<url>" bun run packages/infra-db/src/migrations/manual/2026-03-18-run-all.ts
 *
 * This script runs all manual data migrations in order, verifies each one,
 * and prints a summary. Safe to run multiple times (idempotent).
 *
 * After all migrations pass verification:
 *   1. Remove deprecated columns from Drizzle schemas
 *   2. Remove deprecated fields from domain entity types
 *   3. Run db:push to drop old columns
 */

import { createDatabaseClient } from "../../client";
import {
  migrateSettlementColumns,
  verifySettlementMigration,
} from "./2026-03-18-001-settlement-column-migration";
import {
  migrateGroupRecurringFields,
  verifyGroupRecurringMigration,
} from "./2026-03-18-002-group-recurring-config-migration";
import {
  migrateMultiCurrencyBackfill,
  verifyMultiCurrencyBackfill,
} from "./2026-08-04-003-multi-currency-backfill";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("ERROR: DATABASE_URL environment variable is required");
    process.exit(1);
  }

  const db = createDatabaseClient(databaseUrl);

  console.log("=== Manual Migrations ===\n");

  // Migration 001: Settlement columns
  console.log("--- 001: Settlement Column Migration ---");
  const settlementResults = await migrateSettlementColumns(db);
  console.log("  Debtors migrated:", settlementResults.debtorsMigrated);
  console.log("  Creditors migrated:", settlementResults.creditorsMigrated);
  console.log("  Amounts migrated:", settlementResults.amountsMigrated);
  console.log("  Payment records created:", settlementResults.paymentRecordsCreated);

  const settlementVerify = await verifySettlementMigration(db);
  console.log("  Verification:", settlementVerify.allClear ? "PASS" : "FAIL");
  if (!settlementVerify.allClear) {
    console.log("  Details:", settlementVerify);
  }
  console.log();

  // Migration 002: Group recurring fields
  console.log("--- 002: Group Recurring Config Migration ---");
  const groupResults = await migrateGroupRecurringFields(db);
  console.log("  Configs created:", groupResults.configsCreated);

  const groupVerify = await verifyGroupRecurringMigration(db);
  console.log("  Verification:", groupVerify.allClear ? "PASS" : "FAIL");
  if (!groupVerify.allClear) {
    console.log("  Details:", groupVerify);
  }
  console.log();

  // Migration 003: Multi-currency backfill
  console.log("--- 003: Multi-currency Backfill ---");
  const currencyResults = await migrateMultiCurrencyBackfill(db);
  console.log("  Groups backfilled:", currencyResults.groupsBackfilled);
  console.log("  Settlements backfilled:", currencyResults.settlementsBackfilled);

  const currencyVerify = await verifyMultiCurrencyBackfill(db);
  console.log("  Verification:", currencyVerify.allClear ? "PASS" : "FAIL");
  if (!currencyVerify.allClear) {
    console.log("  Details:", currencyVerify);
  }
  console.log();

  // Summary
  const allPassed = settlementVerify.allClear && groupVerify.allClear && currencyVerify.allClear;
  console.log("=== Summary ===");
  console.log("All migrations:", allPassed ? "PASSED" : "FAILED");

  if (allPassed) {
    console.log("\nNext steps:");
    console.log("  1. Remove deprecated columns from Drizzle schemas");
    console.log("  2. Remove deprecated fields from domain entity types");
    console.log("  3. Run: DATABASE_URL=<url> bun run db:push");
    console.log("  4. Update migration plan status to 'completed'");
  } else {
    console.log("\nSome migrations failed verification. Check details above.");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
