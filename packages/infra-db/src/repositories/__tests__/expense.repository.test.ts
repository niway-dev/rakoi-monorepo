import { describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/neon-http";
import { ExpenseRepository } from "../expense.repository";
import * as schema from "../../schema";
import type { DatabaseClient } from "../../client";

type SetupOptions = {
  currencyInDb?: string | null;
  batchError?: unknown;
};

const createDb = drizzle as unknown as (
  client: unknown,
  config: { schema: typeof schema },
) => DatabaseClient;

function makeDb(opts: SetupOptions = {}) {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const error = Object.assign(new Error("division by zero"), {
    cause: { code: "22012" },
  });
  const client = Object.assign(
    vi.fn(async (sql: string, params?: unknown[]) => {
      calls.push({ sql, params: params ?? [] });
      if (opts.currencyInDb != null) {
        return { rows: [[opts.currencyInDb]] };
      }
      return { rows: [] };
    }),
    {
      transaction: vi.fn(async () => {
        throw opts.batchError ?? error;
      }),
    },
  );
  return { db: createDb({ client }, { schema }), calls };
}

const UPDATE_INPUT = {
  expenseId: "e1",
  description: "Lunch",
  amount: 1000,
  currencyCode: "USD",
  splitType: "even",
  expectedCurrencyCode: "PEN",
  currencyChangeGuard: {
    groupId: "g1",
    createdAfter: new Date("2027-01-01T00:00:00.000Z"),
  },
  payers: [{ memberId: "m1", amount: 1000 }],
  splits: [{ memberId: "m1", amount: 1000 }],
};

describe("ExpenseRepository.update", () => {
  it("runs the update, assertion and payer/split writes in one batch and reports a missing row as notFound", async () => {
    const { db, calls } = makeDb({ currencyInDb: null });
    const repo = new ExpenseRepository(db);

    await expect(repo.update(UPDATE_INPUT)).resolves.toEqual({ status: "notFound" });

    expect(calls).toHaveLength(7);
    expect(calls[0]!.sql).toMatch(/^update "rakoi_expense"/);
    expect(calls[1]!.sql).toContain("1 / count(*)");
    expect(calls[1]!.sql).toContain(`"rakoi_expense"."updated_at" = now()`);
    expect(calls[2]!.sql).toMatch(/^delete from "rakoi_expense_payer"/);
    expect(calls[3]!.sql).toMatch(/^insert into "rakoi_expense_payer"/);
    expect(calls[4]!.sql).toMatch(/^delete from "rakoi_expense_split"/);
    expect(calls[5]!.sql).toMatch(/^insert into "rakoi_expense_split"/);
  });

  it("reports a different stored currency after 22012 as currencyConflict", async () => {
    const { db } = makeDb({ currencyInDb: "EUR" });
    const repo = new ExpenseRepository(db);

    await expect(repo.update(UPDATE_INPUT)).resolves.toEqual({ status: "currencyConflict" });
  });

  it("reports the same stored currency after 22012 as currencyLocked", async () => {
    const { db } = makeDb({ currencyInDb: "PEN" });
    const repo = new ExpenseRepository(db);

    await expect(repo.update(UPDATE_INPUT)).resolves.toEqual({ status: "currencyLocked" });
  });

  it("keeps plain edits guarded by the expected currency and in the same single batch", async () => {
    const { db, calls } = makeDb({ currencyInDb: "EUR" });
    const repo = new ExpenseRepository(db);

    await expect(
      repo.update({ ...UPDATE_INPUT, currencyCode: "PEN", currencyChangeGuard: undefined }),
    ).resolves.toEqual({ status: "currencyConflict" });

    expect(calls).toHaveLength(7);
    expect(calls[0]!.sql).toMatch(/^update "rakoi_expense"/);
    expect(calls[0]!.sql).toContain(`"rakoi_expense"."currency_code" = $6`);
    expect(calls[0]!.sql).not.toContain("not exists");
    expect(calls[1]!.sql).toContain("1 / count(*)");
    expect(calls[2]!.sql).toMatch(/^delete from "rakoi_expense_payer"/);
    expect(calls[5]!.sql).toMatch(/^insert into "rakoi_expense_split"/);
  });

  it("reads the division-by-zero SQLSTATE from a direct error code too", async () => {
    const direct = Object.assign(new Error("division by zero"), { code: "22012" });
    const { db } = makeDb({ currencyInDb: "PEN", batchError: direct });
    const repo = new ExpenseRepository(db);

    await expect(repo.update(UPDATE_INPUT)).resolves.toEqual({ status: "currencyLocked" });
  });

  it("rethrows errors that are not division by zero", async () => {
    const other = Object.assign(new Error("connection lost"), { code: "08006" });
    const { db } = makeDb({ currencyInDb: "PEN", batchError: other });
    const repo = new ExpenseRepository(db);

    await expect(repo.update(UPDATE_INPUT)).rejects.toBe(other);
  });
});
