import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";

export type SchemaColumn = { table: string; column: string };
export type MissingSchema = { tables: string[]; columns: string[] };

export function listSchemaColumns(schema: Record<string, unknown>): SchemaColumn[] {
  return Object.values(schema).flatMap((value) => {
    if (!is(value, PgTable)) return [];
    const { name, columns } = getTableConfig(value);
    return columns.map((column) => ({ table: name, column: column.name }));
  });
}

/**
 * Only what the code needs and the database lacks. Extra database columns are
 * fine: they are the normal state between adding a column and dropping the old one.
 */
export function findMissingSchema(expected: SchemaColumn[], actual: SchemaColumn[]): MissingSchema {
  const actualTables = new Set(actual.map((c) => c.table));
  const actualColumns = new Set(actual.map((c) => `${c.table}.${c.column}`));
  const tables = new Set<string>();
  const columns: string[] = [];

  for (const { table, column } of expected) {
    const qualified = `${table}.${column}`;
    if (!actualTables.has(table)) tables.add(table);
    else if (!actualColumns.has(qualified)) columns.push(qualified);
  }

  return { tables: [...tables], columns };
}

export function formatDriftReport({ tables, columns }: MissingSchema): string {
  return [
    "## Deploy blocked: the database is behind the code",
    "",
    "Deploying now would break every query on these tables. Nothing was deployed.",
    "",
    ...tables.map((table) => `- missing table \`${table}\``),
    ...columns.map((column) => `- missing column \`${column}\``),
    "",
    "To fix it:",
    "",
    '1. From an up-to-date `main`, run `DATABASE_URL="<production url>" bun run db:push:ci`.',
    "   Careful: `db:push` also drops columns that the schema no longer has.",
    "2. Run the pending backfill in `packages/infra-db/src/migrations/manual/`, if there is one.",
    "3. Re-run this workflow.",
  ].join("\n");
}
