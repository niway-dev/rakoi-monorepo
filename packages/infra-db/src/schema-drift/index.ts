import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";

export type SchemaColumn = { table: string; column: string };
export type MissingSchema = { tables: string[]; columns: string[] };
export type DriftReport = MissingSchema & { pending: string[]; hasHistory: boolean };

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

export function formatDriftReport({ tables, columns, pending, hasHistory }: DriftReport): string {
  const steps = [
    ...(hasHistory
      ? []
      : [
          'This database has no migration history. Run `DATABASE_URL="<production url>" bun run db:baseline` once.',
        ]),
    'From an up-to-date `main`, run `DATABASE_URL="<production url>" bun run db:migrate:ci`.',
    "Re-run this workflow.",
  ];

  return [
    "## Deploy blocked: the database is behind the code",
    "",
    "Deploying now could break queries on these tables. Nothing was deployed.",
    "",
    ...tables.map((table) => `- missing table \`${table}\``),
    ...columns.map((column) => `- missing column \`${column}\``),
    ...pending.map((tag) => `- pending migration \`${tag}\``),
    "",
    "To fix it:",
    "",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
  ].join("\n");
}
