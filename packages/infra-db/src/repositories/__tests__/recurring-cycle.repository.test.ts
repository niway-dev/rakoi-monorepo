import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NewRecurringCycle } from "@rakoi/domain/repositories";
import type { DatabaseClient } from "../../client";
import { MIGRATIONS_FOLDER } from "../../migration-history";
import * as schema from "../../schema";
import { BillingPeriodRepository } from "../billing-period.repository";
import { RecurringConfigRepository } from "../recurring-config.repository";
import { RecurringCycleRepository, type Atomically } from "../recurring-cycle.repository";

// Each test boots a real Postgres (WASM), slow on a busy CI runner.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const createDb = (client: PGlite) => drizzle(client, { schema });
let db: ReturnType<typeof createDb>;
let cycles: RecurringCycleRepository;
let configs: RecurringConfigRepository;
let periods: BillingPeriodRepository;

beforeEach(async () => {
  const client = new PGlite();
  db = createDb(client);
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

  // PGlite has no batch; a transaction gives the same all-or-nothing writes.
  const atomically: Atomically = (statements) =>
    db.transaction(async (tx) => {
      const results: unknown[] = [];
      for (const statement of statements(tx as unknown as DatabaseClient)) {
        results.push(await statement);
      }
      return results;
    });
  const client_ = db as unknown as DatabaseClient;
  cycles = new RecurringCycleRepository(client_, atomically);
  configs = new RecurringConfigRepository(client_);
  periods = new BillingPeriodRepository(client_);

  await db.insert(schema.userTable).values({ id: "u-ana", name: "Ana", email: "ana@rakoi.test" });
  await db
    .insert(schema.groupTable)
    .values({ id: "g1", name: "Depa", currencyCode: "PEN", createdById: "u-ana" });
  await db.insert(schema.groupMemberTable).values([
    { id: "m-ana", groupId: "g1", userId: "u-ana", displayName: "Ana", role: "admin" },
    { id: "m-beto", groupId: "g1", userId: null, displayName: "Beto", isOffline: true },
  ]);
  await db.insert(schema.recurringConfigTable).values({
    id: "c1",
    groupId: "g1",
    name: "Rent",
    amount: 1000,
    frequency: "monthly",
    billingDay: 1,
    payerId: "m-ana",
    startDate: day("2027-01-01"),
    nextDueDate: day("2027-02-01"),
  });

  return () => client.close();
});

const cycle = (overrides: Partial<NewRecurringCycle> = {}): NewRecurringCycle => ({
  configId: "c1",
  groupId: "g1",
  expectedNextDueDate: day("2027-02-01"),
  nextDueDate: day("2027-03-01"),
  periodStart: day("2027-02-01"),
  periodEnd: day("2027-03-01"),
  createdAt: new Date("2027-02-01T09:00:00.000Z"),
  expense: {
    description: "Rent — feb",
    amount: 1000,
    currencyCode: "PEN",
    splitType: "even",
    createdById: "u-ana",
    payers: [{ memberId: "m-ana", amount: 1000 }],
    splits: [
      { memberId: "m-ana", amount: 500 },
      { memberId: "m-beto", amount: 500 },
    ],
  },
  settlements: [{ debtorId: "m-beto", creditorId: "m-ana", amount: 500 }],
  notifications: [
    { userId: "u-ana", type: "expense_added", title: "Rent", body: "New", data: { a: "1" } },
  ],
  ...overrides,
});

const counts = async () => ({
  periods: (await db.select().from(schema.billingPeriodTable)).length,
  expenses: (await db.select().from(schema.expenseTable)).length,
  payers: (await db.select().from(schema.expensePayerTable)).length,
  splits: (await db.select().from(schema.expenseSplitTable)).length,
  settlements: (await db.select().from(schema.settlementTable)).length,
  notifications: (await db.select().from(schema.notificationTable)).length,
});

const NOTHING = {
  periods: 0,
  expenses: 0,
  payers: 0,
  splits: 0,
  settlements: 0,
  notifications: 0,
};
const ONE_CYCLE = {
  periods: 1,
  expenses: 1,
  payers: 1,
  splits: 2,
  settlements: 1,
  notifications: 1,
};

const nextDueDate = async () => (await configs.findById("c1"))!.nextDueDate;

describe("createCycle", () => {
  it("writes the cycle, links its rows and moves the next due date", async () => {
    const result = await cycles.createCycle(cycle());

    expect(result.status).toBe("created");
    expect(await counts()).toEqual(ONE_CYCLE);
    expect(await nextDueDate()).toEqual(day("2027-03-01"));

    const [period] = await db.select().from(schema.billingPeriodTable);
    const [expense] = await db.select().from(schema.expenseTable);
    const [settlement] = await db.select().from(schema.settlementTable);
    const [notification] = await db.select().from(schema.notificationTable);
    expect(period).toMatchObject({
      recurringConfigId: "c1",
      periodStart: day("2027-02-01"),
      periodEnd: day("2027-03-01"),
      expenseId: expense!.id,
      createdAt: new Date("2027-02-01T09:00:00.000Z"),
    });
    expect(expense).toMatchObject({ isAutoGenerated: true, billingPeriodId: period!.id });
    expect(settlement).toMatchObject({ billingPeriodId: period!.id, remainingAmount: 500 });
    expect(settlement).toMatchObject({ fromCurrency: "PEN", toCurrency: "PEN" });
    expect(JSON.parse(notification!.data!)).toEqual({
      a: "1",
      billing_period_id: period!.id,
      expense_id: expense!.id,
    });
    if (result.status === "created") {
      expect(result.billingPeriod.id).toBe(period!.id);
      expect(result.expense.id).toBe(expense!.id);
    }
  });

  it("creates a cycle with nobody else to charge", async () => {
    await cycles.createCycle(cycle({ settlements: [], notifications: [] }));

    expect(await counts()).toEqual({ ...ONE_CYCLE, settlements: 0, notifications: 0 });
  });

  it("creates a cycle for a config that has no next due date yet", async () => {
    await db.update(schema.recurringConfigTable).set({ nextDueDate: null });

    const result = await cycles.createCycle(cycle({ expectedNextDueDate: null }));

    expect(result.status).toBe("created");
  });

  // PGlite has one connection, so the second run starts when the first is done:
  // this covers the claim, not the wait on the row lock.
  it("charges once when a second run writes the same cycle right after", async () => {
    const results = await Promise.all([cycles.createCycle(cycle()), cycles.createCycle(cycle())]);

    expect(results.map((r) => r.status).sort()).toEqual(["already_created", "created"]);
    expect(await counts()).toEqual(ONE_CYCLE);
  });

  it("writes nothing when the config moved on since it was read", async () => {
    const result = await cycles.createCycle(cycle({ expectedNextDueDate: day("2027-01-01") }));

    expect(result.status).toBe("stale");
    expect(await counts()).toEqual(NOTHING);
    expect(await nextDueDate()).toEqual(day("2027-02-01"));
  });

  it("writes nothing when the config was paused since it was read", async () => {
    await db.update(schema.recurringConfigTable).set({ isActive: false });

    const result = await cycles.createCycle(cycle());

    expect(result.status).toBe("stale");
    expect(await counts()).toEqual(NOTHING);
  });

  it("does not write the same period twice, even if the config points at it again", async () => {
    await cycles.createCycle(cycle());
    await db.update(schema.recurringConfigTable).set({ nextDueDate: day("2027-02-01") });

    const result = await cycles.createCycle(cycle());

    expect(result.status).toBe("already_created");
    expect(await counts()).toEqual(ONE_CYCLE);
  });

  it("leaves nothing behind when a write in the middle fails, and can be retried", async () => {
    const broken = cycle();
    broken.settlements = [{ debtorId: "nobody", creditorId: "m-ana", amount: 500 }];

    await expect(cycles.createCycle(broken)).rejects.toThrow();

    expect(await counts()).toEqual(NOTHING);
    expect(await nextDueDate()).toEqual(day("2027-02-01"));

    await cycles.createCycle(cycle());
    expect(await counts()).toEqual(ONE_CYCLE);
  });
});

describe("findDue", () => {
  const ids = async (today: string) =>
    (await configs.findDue(day(today))).map(({ config, groupArchived }) => ({
      id: config.id,
      groupArchived,
    }));

  it("returns active configs due today or earlier, and those never scheduled", async () => {
    expect(await ids("2027-01-31")).toEqual([]);
    expect(await ids("2027-02-01")).toEqual([{ id: "c1", groupArchived: false }]);

    await db.update(schema.recurringConfigTable).set({ nextDueDate: null });
    expect(await ids("2027-01-31")).toEqual([{ id: "c1", groupArchived: false }]);
  });

  it("leaves out paused configs and deleted groups, and marks archived groups", async () => {
    await db.update(schema.groupTable).set({ archivedAt: new Date() });
    expect(await ids("2027-02-01")).toEqual([{ id: "c1", groupArchived: true }]);

    await db.update(schema.groupTable).set({ deletedAt: new Date() });
    expect(await ids("2027-02-01")).toEqual([]);

    await db.update(schema.groupTable).set({ deletedAt: null });
    await db.update(schema.recurringConfigTable).set({ isActive: false });
    expect(await ids("2027-02-01")).toEqual([]);
  });
});

describe("advance and pause", () => {
  it("move the config only while it is where it was read", async () => {
    await configs.advance("c1", day("2027-01-01"), day("2027-05-01"));
    await configs.pause("c1", null);
    expect(await configs.findById("c1")).toMatchObject({
      isActive: true,
      nextDueDate: day("2027-02-01"),
    });

    await configs.advance("c1", day("2027-02-01"), day("2027-05-01"));
    expect(await nextDueDate()).toEqual(day("2027-05-01"));

    await configs.pause("c1", day("2027-05-01"));
    expect(await configs.findById("c1")).toMatchObject({ isActive: false, nextDueDate: null });
  });
});

describe("findLatestByConfigId", () => {
  it("returns the latest period of that config", async () => {
    expect(await periods.findLatestByConfigId("c1")).toBeNull();

    await cycles.createCycle(cycle());
    await cycles.createCycle(
      cycle({
        expectedNextDueDate: day("2027-03-01"),
        nextDueDate: day("2027-04-01"),
        periodStart: day("2027-03-01"),
        periodEnd: day("2027-04-01"),
      }),
    );

    const latest = await periods.findLatestByConfigId("c1");
    expect(latest?.periodStart).toEqual(day("2027-03-01"));
  });

  it("keeps old periods, which name no config", async () => {
    const values = {
      groupId: "g1",
      periodStart: day("2026-01-01"),
      periodEnd: day("2026-02-01"),
      totalAmount: 1,
    };
    await db.insert(schema.billingPeriodTable).values([values, values]);

    expect(
      await db
        .select()
        .from(schema.billingPeriodTable)
        .where(eq(schema.billingPeriodTable.groupId, "g1")),
    ).toHaveLength(2);
  });
});
