/**
 * Fails when the database in DATABASE_URL lacks a table or column that the
 * Drizzle schema declares. Read-only. Runs before every production deploy.
 *
 * Usage: DATABASE_URL="<url>" bun run db:check
 */
import { appendFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import * as schema from "../schema";
import {
  findMissingSchema,
  formatDriftReport,
  listSchemaColumns,
  type SchemaColumn,
} from "./index";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("ERROR: DATABASE_URL environment variable is required");
  process.exit(1);
}

const sql = neon(databaseUrl);
const actual = (await sql`
  SELECT table_name AS "table", column_name AS "column"
  FROM information_schema.columns
  WHERE table_schema = 'public'
`) as SchemaColumn[];

const missing = findMissingSchema(listSchemaColumns(schema), actual);

if (missing.tables.length + missing.columns.length > 0) {
  const report = formatDriftReport(missing);
  console.error(report);
  if (process.env.GITHUB_ACTIONS) {
    const names = [...missing.tables, ...missing.columns].join(", ");
    console.log(`::error title=Run db:push on production first::Database is missing: ${names}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  }
  process.exit(1);
}

console.log("Database has every table and column the code needs.");
