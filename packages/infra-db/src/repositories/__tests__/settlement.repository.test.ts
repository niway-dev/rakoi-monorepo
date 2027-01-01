import { describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/neon-http";
import { SettlementRepository } from "../settlement.repository";
import * as schema from "../../schema";
import type { DatabaseClient } from "../../client";

const createDb = drizzle as unknown as (
  client: unknown,
  config: { schema: typeof schema },
) => DatabaseClient;

function makeDb() {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const client = vi.fn(async (sql: string, params?: unknown[]) => {
    calls.push({ sql, params: params ?? [] });
    return { rows: [] };
  });
  return { db: createDb({ client }, { schema }), calls };
}

describe("SettlementRepository", () => {
  it("findOpenByPair ignores cross-currency settlements", async () => {
    const { db, calls } = makeDb();
    const repo = new SettlementRepository(db);

    await repo.findOpenByPair("g1", "m1", "m2", "JPY");

    expect(calls).toHaveLength(1);
    const sql = calls[0]!.sql;
    expect(sql).toContain(`"rakoi_settlement"."from_currency"`);
    expect(sql).toContain(`"rakoi_settlement"."to_currency"`);
    expect(sql).toMatch(/not\s*\(/i);
  });

  it("create inserts to_amount", async () => {
    const { db, calls } = makeDb();
    const repo = new SettlementRepository(db);

    await repo
      .create({
        groupId: "g1",
        debtorId: "m1",
        creditorId: "m2",
        originalAmount: 10000,
        remainingAmount: 10000,
        fromCurrency: "USD",
        toCurrency: "PEN",
        rate: "3.75000000",
        rateSource: "manual",
        toAmount: 37500,
      })
      .catch(() => undefined);

    expect(calls).toHaveLength(1);
    expect(calls[0]!.sql).toContain(`"to_amount"`);
    expect(calls[0]!.params).toContain(37500);
  });
});
