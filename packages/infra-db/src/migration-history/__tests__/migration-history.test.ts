import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../../schema";
import { findMissingSchema, listSchemaColumns } from "../../schema-drift";
import {
  assertDeletionsConfirmed,
  baselineDatabase,
  hasMigrationHistory,
  listPendingMigrations,
  MIGRATIONS_FOLDER,
  readBaselineColumns,
  readMigrations,
  type RunQuery,
} from "../index";

// Each test boots a real Postgres (WASM), slow on a busy CI runner.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const migrations = readMigrations();
const expected = listSchemaColumns(schema);
const baselineColumns = readBaselineColumns();

let client: PGlite;
let query: RunQuery;

const applyMigrations = () => migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });

/** A database that `db:push` built before migrations existed: tables, no history. */
const createPushedDatabase = async () => {
  await client.exec(migrations[0]!.sql);
};

beforeEach(async () => {
  client = new PGlite();
  query = async (text, params) => (await client.query<Record<string, unknown>>(text, params)).rows;
  return () => client.close();
});

describe("committed migrations", () => {
  it("build every table and column the code needs on an empty database", async () => {
    await applyMigrations();

    const actual = await query(
      `SELECT table_name AS "table", column_name AS "column"
       FROM information_schema.columns WHERE table_schema = 'public'`,
    );
    expect(findMissingSchema(expected, actual as typeof expected)).toEqual({
      tables: [],
      columns: [],
    });
  });
});

describe("listPendingMigrations", () => {
  it("lists every migration when the database has no history", async () => {
    expect(await listPendingMigrations(query, migrations)).toEqual(migrations);
  });

  it("lists nothing once drizzle applied them all", async () => {
    await applyMigrations();

    expect(await listPendingMigrations(query, migrations)).toEqual([]);
  });

  it("lists a migration older than the last applied one, which drizzle skips silently", async () => {
    await applyMigrations();
    const late = { tag: "0001_late", when: migrations[0]!.when - 1, hash: "x", sql: "" };

    expect(await listPendingMigrations(query, [late, ...migrations])).toEqual([late]);
  });
});

describe("baselineDatabase", () => {
  it("lets drizzle migrate a pushed database without re-running the baseline or losing rows", async () => {
    await createPushedDatabase();
    await client.exec(
      `INSERT INTO rakoi_user (id, name, email) VALUES ('u1', 'Ana', 'ana@rakoi.test')`,
    );

    await baselineDatabase(query, migrations, baselineColumns);
    await applyMigrations();

    expect(await query(`SELECT id FROM rakoi_user`)).toEqual([{ id: "u1" }]);
    expect(await listPendingMigrations(query, migrations)).toEqual([]);
  });

  it("marks only the baseline, so later migrations still run", async () => {
    await createPushedDatabase();
    const next = { tag: "0001_next", when: migrations[0]!.when + 1, hash: "x", sql: "" };

    await baselineDatabase(query, [migrations[0]!, next], baselineColumns);

    expect(await listPendingMigrations(query, [migrations[0]!, next])).toEqual([next]);
  });

  it("refuses a database that lacks a column the baseline has", async () => {
    await createPushedDatabase();
    await client.exec(`ALTER TABLE rakoi_recurring_bill DROP COLUMN type`);

    await expect(baselineDatabase(query, migrations, baselineColumns)).rejects.toThrow(
      "rakoi_recurring_bill.type",
    );
    expect(await hasMigrationHistory(query)).toBe(false);
  });

  it("refuses a database that already has history", async () => {
    await applyMigrations();

    await expect(baselineDatabase(query, migrations, baselineColumns)).rejects.toThrow(
      "already has a migration history",
    );
  });
});

describe("assertDeletionsConfirmed", () => {
  const drop = {
    tag: "0001_drop_note",
    when: migrations.at(-1)!.when + 1,
    hash: "x",
    sql: `-- destructive-ok: unused\nALTER TABLE "rakoi_group" DROP COLUMN "note";`,
  };
  const add = { ...drop, tag: "0002_add", when: drop.when + 1, sql: `CREATE TABLE "x" ();` };

  it("stops a pending deletion, also when it would travel with an addition", async () => {
    await applyMigrations();

    await expect(
      assertDeletionsConfirmed(query, [...migrations, drop, add], false),
    ).rejects.toThrow("0001_drop_note");
  });

  it("lets a confirmed deletion through", async () => {
    await applyMigrations();

    await expect(
      assertDeletionsConfirmed(query, [...migrations, drop], true),
    ).resolves.toBeUndefined();
  });

  it("lets additions through without confirmation", async () => {
    await applyMigrations();

    await expect(
      assertDeletionsConfirmed(query, [...migrations, add], false),
    ).resolves.toBeUndefined();
  });

  it("does not ask on a new database, which has nothing to lose", async () => {
    await expect(
      assertDeletionsConfirmed(query, [...migrations, drop], false),
    ).resolves.toBeUndefined();
  });
});
