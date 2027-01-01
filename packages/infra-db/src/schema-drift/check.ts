/**
 * Fails when the database in DATABASE_URL lacks a table or column that the
 * Drizzle schema declares, or an addition from a committed migration.
 * Read-only. Runs before every production deploy.
 *
 * Usage: DATABASE_URL="<url>" bun run db:check
 */
import { appendFileSync } from "node:fs";
import { hasMigrationHistory, listPendingMigrations, readMigrations } from "../migration-history";
import { connectFromEnv } from "../migration-history/neon-query";
import { splitPendingByDeploy } from "../migration-history/safety";
import * as schema from "../schema";
import {
  findMissingSchema,
  formatDriftReport,
  listSchemaColumns,
  type SchemaColumn,
} from "./index";

const query = connectFromEnv();
const actual = (await query(`
  SELECT table_name AS "table", column_name AS "column"
  FROM information_schema.columns
  WHERE table_schema = 'public'
`)) as SchemaColumn[];

const missing = findMissingSchema(listSchemaColumns(schema), actual);
const { beforeDeploy, afterDeploy } = splitPendingByDeploy(
  await listPendingMigrations(query, readMigrations()),
);

if (missing.tables.length + missing.columns.length + beforeDeploy.length > 0) {
  const report = formatDriftReport({
    ...missing,
    pending: beforeDeploy,
    hasHistory: await hasMigrationHistory(query),
  });
  console.error(report);
  if (process.env.GITHUB_ACTIONS) {
    const names = [...missing.tables, ...missing.columns, ...beforeDeploy].join(", ");
    console.log(`::error title=Migrate production first::Database is missing: ${names}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  }
  process.exit(1);
}

if (afterDeploy.length > 0) {
  const names = afterDeploy.join(", ");
  const prefix = process.env.GITHUB_ACTIONS ? "::warning title=Migrate after this deploy::" : "";
  console.log(`${prefix}These migrations delete something. Apply them after the deploy: ${names}`);
}
console.log("Database has every table, column and migration the code needs.");
