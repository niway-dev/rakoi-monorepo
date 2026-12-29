import { describe, expect, it } from "vitest";
import * as schema from "../../schema";
import { findMissingSchema, formatDriftReport, listSchemaColumns } from "../index";

const expected = listSchemaColumns(schema);

describe("listSchemaColumns", () => {
  it("lists the database names of tables and columns, not the TypeScript ones", () => {
    expect(expected).toContainEqual({ table: "rakoi_group", column: "base_currency" });
  });

  it("ignores schema exports that are not tables", () => {
    expect(listSchemaColumns({ groupRelations: schema.groupRelations })).toEqual([]);
  });
});

describe("findMissingSchema", () => {
  it("reports nothing when the database has every column", () => {
    expect(findMissingSchema(expected, expected)).toEqual({ tables: [], columns: [] });
  });

  it("reports a column the code selects but the database lacks", () => {
    const actual = expected.filter(
      (c) => !(c.table === "rakoi_group" && c.column === "base_currency"),
    );

    expect(findMissingSchema(expected, actual)).toEqual({
      tables: [],
      columns: ["rakoi_group.base_currency"],
    });
  });

  it("reports a missing table once instead of listing each of its columns", () => {
    const actual = expected.filter((c) => c.table !== "rakoi_exchange_rate");

    expect(findMissingSchema(expected, actual)).toEqual({
      tables: ["rakoi_exchange_rate"],
      columns: [],
    });
  });

  it("allows extra database columns, which old code may still need", () => {
    const actual = [...expected, { table: "rakoi_group", column: "legacy_column" }];

    expect(findMissingSchema(expected, actual)).toEqual({ tables: [], columns: [] });
  });
});

describe("formatDriftReport", () => {
  it("names what is missing and the command that fixes it", () => {
    const report = formatDriftReport({
      tables: ["rakoi_exchange_rate"],
      columns: ["rakoi_group.base_currency"],
    });

    expect(report).toContain("rakoi_exchange_rate");
    expect(report).toContain("rakoi_group.base_currency");
    expect(report).toContain("bun run db:push:ci");
  });
});
