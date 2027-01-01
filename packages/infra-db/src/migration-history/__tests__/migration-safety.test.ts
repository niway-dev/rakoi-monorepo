import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as schema from "../../schema";
import { MIGRATIONS_FOLDER, readMigrations } from "../index";
import {
  findUnapprovedDestructiveStatements,
  mixesSafeAndDestructive,
  splitPendingByDeploy,
} from "../safety";

// drizzle-kit/api is CommonJS that calls require(), which the ESM build lacks.
const { generateDrizzleJson, generateMigration } = createRequire(import.meta.url)(
  "drizzle-kit/api",
) as typeof import("drizzle-kit/api");

const migrations = readMigrations();

describe("findUnapprovedDestructiveStatements", () => {
  it.each([
    `DROP TABLE "rakoi_group";`,
    `ALTER TABLE "rakoi_group" DROP COLUMN "name";`,
    `ALTER TABLE "rakoi_group" DROP CONSTRAINT "group_fk";`,
    `ALTER TABLE "rakoi_group" RENAME COLUMN "name" TO "title";`,
    `ALTER TABLE "rakoi_group" ALTER COLUMN "name" SET DATA TYPE integer;`,
    `TRUNCATE "rakoi_group";`,
    `DELETE FROM "rakoi_group";`,
    `ALTER TABLE "rakoi_group" SET SCHEMA "archive";`,
    `ALTER TABLE "rakoi_group" ALTER COLUMN "full name" TYPE integer;`,
    `ALTER TABLE "rakoi_group" ALTER "name" TYPE integer;`,
    `DO $$ BEGIN DROP TABLE "rakoi_group"; END $$;`,
  ])("reports %s", (statement) => {
    expect(findUnapprovedDestructiveStatements(statement)).toEqual([statement]);
  });

  it.each([
    `ALTER TABLE "rakoi_recurring_bill" ADD COLUMN "type" text DEFAULT 'expense' NOT NULL;`,
    `ALTER TABLE "rakoi_group" ALTER COLUMN "name" DROP NOT NULL;`,
    `ALTER TABLE "rakoi_group" ALTER COLUMN "name" DROP DEFAULT;`,
    `ALTER TABLE "a" ADD CONSTRAINT "a_fk" FOREIGN KEY ("b") REFERENCES "b"("id") ON DELETE cascade;`,
    `ALTER TABLE "a" ADD COLUMN "b" text DEFAULT 'drop table x; truncate y';`,
    `ALTER TABLE "a" ADD COLUMN "rename" text;`,
    `ALTER TABLE a ALTER COLUMN type SET DEFAULT 'expense';`,
    `UPDATE "a" SET "b" = E'it\\'s; DROP TABLE "x";';`,
    `-- this used to DROP TABLE "rakoi_group"\nCREATE TABLE "x" ("id" text);`,
  ])("allows %s", (statement) => {
    expect(findUnapprovedDestructiveStatements(statement)).toEqual([]);
  });

  it("finds the destructive statement among safe ones", () => {
    const sql = `CREATE TABLE "x" ("id" text);--> statement-breakpoint\nDROP TABLE "y";`;

    expect(findUnapprovedDestructiveStatements(sql)).toEqual([`DROP TABLE "y";`]);
  });

  it("finds a destructive statement after a string with an escaped quote", () => {
    const sql = `UPDATE "a" SET "b" = E'it\\'s';\nDROP TABLE "y";\nUPDATE "a" SET "b" = 'x';`;

    expect(findUnapprovedDestructiveStatements(sql)).toEqual([`DROP TABLE "y";`]);
  });

  it("allows a destructive migration that states why it is the last step", () => {
    const sql = `-- destructive-ok: no release has read y since #120\nDROP TABLE "y";`;

    expect(findUnapprovedDestructiveStatements(sql)).toEqual([]);
  });

  it("approves one statement, not the whole file", () => {
    const sql = `-- destructive-ok: unused since #120\nDROP TABLE "y";\nDROP TABLE "z";`;

    expect(findUnapprovedDestructiveStatements(sql)).toEqual([`DROP TABLE "z";`]);
  });

  it.each([
    ["a trailing comment", `DROP TABLE "y"; -- old\nDROP TABLE "z";`],
    ["one line", `DROP TABLE "y"; DROP TABLE "z";`],
    ["Windows line endings", `DROP TABLE "y";\r\nDROP TABLE "z";`],
  ])("does not extend an approval to the next statement after %s", (_, statements) => {
    const sql = `-- destructive-ok: unused since #120\n${statements}`;

    expect(findUnapprovedDestructiveStatements(sql)).toEqual([`DROP TABLE "z";`]);
  });

  it("ignores an approval inside a string", () => {
    const sql = `DELETE FROM "y" WHERE "note" = '\n-- destructive-ok: x';`;

    expect(findUnapprovedDestructiveStatements(sql)).toEqual([sql]);
  });

  it("sees a deletion hidden by a block comment or by dashes in a string", () => {
    expect(findUnapprovedDestructiveStatements(`ALTER TABLE "t" DROP/**/COLUMN "c";`)).toHaveLength(
      1,
    );
    expect(
      findUnapprovedDestructiveStatements(
        `ALTER TABLE "t" ALTER COLUMN "c" SET DEFAULT '--'; DROP TABLE "d";`,
      ),
    ).toEqual([`DROP TABLE "d";`]);
  });

  it("does not accept an approval without a reason", () => {
    expect(findUnapprovedDestructiveStatements(`-- destructive-ok:\nDROP TABLE "y";`)).toEqual([
      `DROP TABLE "y";`,
    ]);
  });
});

const addColumn = `ALTER TABLE "a" ADD COLUMN "b" text;`;
const dropColumn = `-- destructive-ok: unused since #120\nALTER TABLE "a" DROP COLUMN "c";`;

describe("mixesSafeAndDestructive", () => {
  it.each([
    ["only additions", `${addColumn}\n${addColumn}`, false],
    ["only deletions", `${dropColumn}\n${dropColumn}`, false],
    ["both", `${addColumn}\n${dropColumn}`, true],
  ])("with %s", (_, sql, expected) => {
    expect(mixesSafeAndDestructive(sql)).toBe(expected);
  });
});

describe("splitPendingByDeploy", () => {
  it("blocks the deploy on additions and leaves deletions for after it", () => {
    const add = { tag: "0001_add", when: 1, hash: "a", sql: addColumn };
    const drop = { tag: "0002_drop", when: 2, hash: "b", sql: dropColumn };

    expect(splitPendingByDeploy([add, drop])).toEqual({
      beforeDeploy: ["0001_add"],
      afterDeploy: ["0002_drop"],
    });
  });
});

describe("committed migrations", () => {
  it("never delete anything without an approval", () => {
    const found = migrations.flatMap((m) => findUnapprovedDestructiveStatements(m.sql));

    expect(found).toEqual([]);
  });

  it("keep deletions apart from additions, so each can run on its side of the deploy", () => {
    expect(migrations.filter((m) => mixesSafeAndDestructive(m.sql)).map((m) => m.tag)).toEqual([]);
  });

  it("are in chronological order, because drizzle skips one older than the last applied", () => {
    const times = migrations.map((m) => m.when);

    expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
  });

  it("match the schema, so a schema change without `bun run db:generate` fails here", async () => {
    const last = String(migrations.length - 1).padStart(4, "0");
    const snapshot = JSON.parse(
      readFileSync(join(MIGRATIONS_FOLDER, "meta", `${last}_snapshot.json`), "utf8"),
    );

    expect(await generateMigration(snapshot, generateDrizzleJson(schema, snapshot.id))).toEqual([]);
  });
});
