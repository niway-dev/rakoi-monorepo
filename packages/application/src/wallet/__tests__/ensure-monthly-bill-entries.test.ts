import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { ensureMonthlyBillEntries } from "../ensure-monthly-bill-entries";
import { LedgerEntryRepo, RecurringBillRepo } from "../../services";
import { mockLedgerEntryRepo, mockRecurringBillRepo } from "../../__tests__/mocks/repos";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_SYNC_STATUS,
  LEDGER_ENTRY_STATUS,
} from "@rakoi/domain/constants";

const activeBill = {
  id: "bill-1",
  userId: "user-1",
  name: "Netflix",
  amount: 3990,
  currency: "PEN",
  category: "entertainment",
  dueDayOfMonth: 15,
  active: true,
  type: "expense" as const,
  createdAt: new Date("2026-01-10T12:00:00Z"),
  updatedAt: new Date(),
};

const createdBillEntry = {
  id: "bill-entry-1",
  recurringBillId: "bill-1",
  userId: "user-1",
  month: "2026-05",
  dueDate: new Date("2026-05-15"),
  paidAt: null,
  ledgerEntryId: null,
  amountOverride: null,
  note: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const createdLedgerEntry = {
  id: "ledger-1",
  userId: "user-1",
  type: "expense" as const,
  amount: 3990,
  currency: "PEN",
  category: "entertainment",
  description: "Netflix — May 2026",
  date: new Date("2026-05-15"),
  receiptUrl: null,
  note: null,
  source: LEDGER_ENTRY_SOURCE.RECURRING_BILL,
  sourceId: "bill-entry-1",
  syncStatus: LEDGER_SYNC_STATUS.DETACHED,
  status: LEDGER_ENTRY_STATUS.PENDING,
  confirmedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("ensureMonthlyBillEntries", () => {
  it("creates bill entry then ledger entry when none exists for the month", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();

    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([activeBill]);
    vi.mocked(billRepo.findEntriesByUserIdAndMonth).mockResolvedValue([]);
    vi.mocked(billRepo.createEntry).mockResolvedValue(createdBillEntry);
    vi.mocked(ledgerRepo.create).mockResolvedValue(createdLedgerEntry);

    const result = await Effect.runPromise(
      ensureMonthlyBillEntries("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe("bill-entry-1");
    expect(billRepo.createEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        recurringBillId: "bill-1",
        userId: "user-1",
        month: "2026-05",
      }),
    );
    expect(ledgerRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        amount: 3990,
        source: LEDGER_ENTRY_SOURCE.RECURRING_BILL,
        status: LEDGER_ENTRY_STATUS.PENDING,
        sourceId: "bill-entry-1",
      }),
    );
  });

  it("creates an income ledger entry for a recurring income bill", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    const incomeBill = {
      ...activeBill,
      id: "bill-income",
      name: "Sueldo",
      amount: 300000,
      category: "salary",
      type: "income" as const,
    };

    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([incomeBill]);
    vi.mocked(billRepo.findEntriesByUserIdAndMonth).mockResolvedValue([]);
    vi.mocked(billRepo.createEntry).mockResolvedValue({
      ...createdBillEntry,
      recurringBillId: "bill-income",
    });
    vi.mocked(ledgerRepo.create).mockResolvedValue({ ...createdLedgerEntry, type: "income" });

    await Effect.runPromise(
      ensureMonthlyBillEntries("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(ledgerRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "income",
        amount: 300000,
        category: "salary",
        source: LEDGER_ENTRY_SOURCE.RECURRING_BILL,
        status: LEDGER_ENTRY_STATUS.PENDING,
      }),
    );
  });

  it("creates monthly entries for both expense and income bills", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    const incomeBill = {
      ...activeBill,
      id: "bill-income",
      name: "Sueldo",
      amount: 300000,
      category: "salary",
      type: "income" as const,
    };

    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([activeBill, incomeBill]);
    vi.mocked(billRepo.findEntriesByUserIdAndMonth).mockResolvedValue([]);
    vi.mocked(billRepo.createEntry).mockImplementation(async (data) => ({
      ...createdBillEntry,
      id: `entry-${data.recurringBillId}`,
      recurringBillId: data.recurringBillId,
    }));
    vi.mocked(ledgerRepo.create).mockResolvedValue(createdLedgerEntry);

    const result = await Effect.runPromise(
      ensureMonthlyBillEntries("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(result).toHaveLength(2);
    expect(vi.mocked(ledgerRepo.create).mock.calls.map(([data]) => data.type)).toEqual([
      "expense",
      "income",
    ]);
  });

  it("is idempotent: skips creation when entry already exists for the month", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();

    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([activeBill]);
    vi.mocked(billRepo.findEntriesByUserIdAndMonth).mockResolvedValue([createdBillEntry]);

    const result = await Effect.runPromise(
      ensureMonthlyBillEntries("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(result).toHaveLength(0);
    expect(ledgerRepo.create).not.toHaveBeenCalled();
    expect(billRepo.createEntry).not.toHaveBeenCalled();
  });

  it("looks the month up once, however many bills there are", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    const missing = { ...activeBill, id: "bill-3" };

    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([
      activeBill,
      { ...activeBill, id: "bill-2" },
      missing,
    ]);
    vi.mocked(billRepo.findEntriesByUserIdAndMonth).mockResolvedValue([
      createdBillEntry,
      { ...createdBillEntry, id: "bill-entry-2", recurringBillId: "bill-2" },
    ]);
    vi.mocked(billRepo.createEntry).mockResolvedValue({
      ...createdBillEntry,
      id: "bill-entry-3",
      recurringBillId: "bill-3",
    });
    vi.mocked(ledgerRepo.create).mockResolvedValue(createdLedgerEntry);

    const result = await Effect.runPromise(
      ensureMonthlyBillEntries("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(billRepo.findEntriesByUserIdAndMonth).toHaveBeenCalledTimes(1);
    expect(billRepo.findEntriesByUserIdAndMonth).toHaveBeenCalledWith("user-1", "2026-05");
    expect(result.map((entry) => entry.recurringBillId)).toEqual(["bill-3"]);
  });

  it("returns empty array when user has no active bills", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();

    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([]);

    const result = await Effect.runPromise(
      ensureMonthlyBillEntries("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(result).toHaveLength(0);
  });
});

describe("ensureMonthlyBillEntries and the month the bill was created", () => {
  // The app is used in Lima (UTC-5), but the server never knows the time zone.
  async function entriesFor(
    createdAt: string,
    month: string,
    options?: { currentMonth?: string },
  ): Promise<number> {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([
      { ...activeBill, createdAt: new Date(createdAt) },
    ]);
    vi.mocked(billRepo.findEntriesByUserIdAndMonth).mockResolvedValue([]);
    vi.mocked(billRepo.createEntry).mockResolvedValue(createdBillEntry);
    vi.mocked(ledgerRepo.create).mockResolvedValue(createdLedgerEntry);

    const result = await Effect.runPromise(
      ensureMonthlyBillEntries("user-1", month, options).pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );
    return result.length;
  }

  it("creates nothing for a month before the bill existed", async () => {
    expect(await entriesFor("2026-05-10T12:00:00Z", "2026-04")).toBe(0);
  });

  it("creates the entry of the creation month and of later ones", async () => {
    expect(await entriesFor("2026-05-10T12:00:00Z", "2026-05")).toBe(1);
    expect(await entriesFor("2026-05-10T12:00:00Z", "2026-06")).toBe(1);
  });

  it("keeps May for a bill created on 31 May in Lima, already June in UTC", async () => {
    const limaEvening = "2026-06-01T02:00:00Z";
    expect(await entriesFor(limaEvening, "2026-05", { currentMonth: "2026-05" })).toBe(1);
    expect(await entriesFor(limaEvening, "2026-05")).toBe(1);
  });

  it("gives a bill created on 1 June no May entry once the person is in June", async () => {
    const firstHours = "2026-06-01T06:00:00Z";
    expect(await entriesFor(firstHours, "2026-05", { currentMonth: "2026-06" })).toBe(0);
    expect(await entriesFor(firstHours, "2026-06", { currentMonth: "2026-06" })).toBe(1);
  });

  it("cannot rule May out in the first hours of June when the caller gives no month", async () => {
    expect(await entriesFor("2026-06-01T11:59:00Z", "2026-05")).toBe(1);
    expect(await entriesFor("2026-06-01T12:00:00Z", "2026-05")).toBe(0);
  });

  it("still fills last month for a bill that existed in it in every time zone", async () => {
    const options = { currentMonth: "2026-06" };
    expect(await entriesFor("2026-05-31T09:59:00Z", "2026-05", options)).toBe(1);
    expect(await entriesFor("2026-05-31T10:00:00Z", "2026-05", options)).toBe(0);
  });

  // The sidebar's count and the wallet ask for the same month at the same time.
  it("carries on when another request created the entry first", async () => {
    const billRepo = mockRecurringBillRepo();
    const ledgerRepo = mockLedgerEntryRepo();
    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([
      activeBill,
      { ...activeBill, id: "bill-2" },
    ]);
    vi.mocked(billRepo.findEntriesByUserIdAndMonth)
      .mockResolvedValueOnce([])
      .mockResolvedValue([createdBillEntry]);
    vi.mocked(billRepo.createEntry)
      .mockRejectedValueOnce(new Error("duplicate key value violates unique constraint"))
      .mockResolvedValue({ ...createdBillEntry, id: "bill-entry-2", recurringBillId: "bill-2" });
    vi.mocked(ledgerRepo.create).mockResolvedValue(createdLedgerEntry);

    const created = await Effect.runPromise(
      ensureMonthlyBillEntries("user-1", "2026-05").pipe(
        Effect.provide(
          Layer.mergeAll(
            Layer.succeed(RecurringBillRepo, billRepo),
            Layer.succeed(LedgerEntryRepo, ledgerRepo),
          ),
        ),
      ),
    );

    expect(created.map((entry) => entry.recurringBillId)).toEqual(["bill-2"]);
    expect(ledgerRepo.create).toHaveBeenCalledTimes(1);
  });

  it("fails when an entry cannot be written and nobody else wrote it", async () => {
    const billRepo = mockRecurringBillRepo();
    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([activeBill]);
    vi.mocked(billRepo.findEntriesByUserIdAndMonth).mockResolvedValue([]);
    vi.mocked(billRepo.createEntry).mockRejectedValue(new Error("connection lost"));

    const result = await Effect.runPromiseExit(
      ensureMonthlyBillEntries("user-1", "2026-05").pipe(
        Effect.provide(
          Layer.mergeAll(
            Layer.succeed(RecurringBillRepo, billRepo),
            Layer.succeed(LedgerEntryRepo, mockLedgerEntryRepo()),
          ),
        ),
      ),
    );

    expect(result._tag).toBe("Failure");
  });
});
