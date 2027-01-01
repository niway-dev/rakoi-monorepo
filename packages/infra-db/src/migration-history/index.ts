import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { findMissingSchema, type SchemaColumn } from "../schema-drift";
import { splitPendingByDeploy } from "./safety";

/** Runs one SQL statement. Lets the same code use Neon in scripts and PGlite in tests. */
export type RunQuery = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

export type Migration = { tag: string; when: number; hash: string; sql: string };

export const MIGRATIONS_FOLDER = join(dirname(fileURLToPath(import.meta.url)), "../migrations");

const readMeta = (file: string) =>
  JSON.parse(readFileSync(join(MIGRATIONS_FOLDER, "meta", file), "utf8"));

export function readMigrations(): Migration[] {
  const { entries } = readMeta("_journal.json") as { entries: { tag: string; when: number }[] };
  // Drizzle computes the hash it stores, so take it from drizzle.
  const files = readMigrationFiles({ migrationsFolder: MIGRATIONS_FOLDER });

  return entries.map(({ tag, when }, index) => ({
    tag,
    when,
    hash: files[index]!.hash,
    sql: readFileSync(join(MIGRATIONS_FOLDER, `${tag}.sql`), "utf8"),
  }));
}

/** What the baseline creates, which is older than today's schema once more migrations exist. */
export function readBaselineColumns(): SchemaColumn[] {
  const { tables } = readMeta("0000_snapshot.json") as {
    tables: Record<string, { name: string; columns: Record<string, { name: string }> }>;
  };
  return Object.values(tables).flatMap(({ name, columns }) =>
    Object.values(columns).map((column) => ({ table: name, column: column.name })),
  );
}

async function readAppliedTimes(query: RunQuery): Promise<Set<number>> {
  const [found] = await query(
    `SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS "exists"`,
  );
  if (!found?.exists) return new Set();
  const rows = await query(`SELECT created_at FROM drizzle.__drizzle_migrations`);
  return new Set(rows.map((row) => Number(row.created_at)));
}

export async function hasMigrationHistory(query: RunQuery): Promise<boolean> {
  return (await readAppliedTimes(query)).size > 0;
}

/**
 * Compares one by one instead of against the last applied migration: drizzle
 * skips a migration older than the last one, and that must not look applied.
 */
export async function listPendingMigrations(
  query: RunQuery,
  migrations: Migration[],
): Promise<Migration[]> {
  const applied = await readAppliedTimes(query);
  return migrations.filter(({ when }) => !applied.has(when));
}

/**
 * `drizzle-kit migrate` applies everything pending at once. Without this, a
 * deletion waiting for its deploy would run together with the next addition.
 */
export async function assertDeletionsConfirmed(
  query: RunQuery,
  migrations: Migration[],
  confirmed: boolean,
): Promise<void> {
  if (confirmed || !(await hasMigrationHistory(query))) return;
  const { afterDeploy } = splitPendingByDeploy(await listPendingMigrations(query, migrations));
  if (afterDeploy.length === 0) return;
  throw new Error(
    `These migrations delete something: ${afterDeploy.join(", ")}. Nothing was applied. ` +
      "Once the code that stopped using that data is deployed, run db:migrate:deletions.",
  );
}

/**
 * Records the first migration as applied, without running it, on a database
 * that `db:push` already built. Changes no application table.
 */
export async function baselineDatabase(
  query: RunQuery,
  migrations: Migration[],
  baselineColumns: SchemaColumn[],
): Promise<void> {
  if (await hasMigrationHistory(query)) {
    throw new Error("This database already has a migration history. Run db:migrate instead.");
  }

  const actual = (await query(
    `SELECT table_name AS "table", column_name AS "column"
     FROM information_schema.columns WHERE table_schema = 'public'`,
  )) as SchemaColumn[];
  const { tables, columns } = findMissingSchema(baselineColumns, actual);
  if (tables.length + columns.length > 0) {
    throw new Error(
      `This database does not match the baseline. Missing: ${[...tables, ...columns].join(", ")}`,
    );
  }

  const baseline = migrations[0];
  if (!baseline) throw new Error("There is no baseline migration.");

  // Same definition drizzle-kit migrate uses when it creates the table.
  await query(`CREATE SCHEMA IF NOT EXISTS drizzle`);
  await query(
    `CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
       id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint
     )`,
  );
  await query(`INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ($1, $2)`, [
    baseline.hash,
    baseline.when,
  ]);
}
