import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { getWalletDashboard } from "../get-wallet-dashboard";
import { LedgerEntryRepo, RecurringBillRepo } from "../../services";
import { mockLedgerEntryRepo, mockRecurringBillRepo } from "../../__tests__/mocks/repos";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_SYNC_STATUS,
  LEDGER_ENTRY_STATUS,
} from "@rakoi/domain/constants";

const makeEntry = (overrides = {}) => ({
  id: "entry-1",
  userId: "user-1",
  type: "expense" as const,
  amount: 5000,
  currency: "PEN",
  category: "food",
  description: "Test entry",
  date: new Date("2026-05-10"),
  receiptUrl: null,
  note: null,
  source: LEDGER_ENTRY_SOURCE.MANUAL,
  sourceId: null,
  syncStatus: LEDGER_SYNC_STATUS.DETACHED,
  status: LEDGER_ENTRY_STATUS.CONFIRMED,
  confirmedAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe("getWalletDashboard", () => {
  it("returns dashboard with netBalance = totalIn - totalOut", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();

    vi.mocked(ledgerRepo.getMonthlySummary).mockResolvedValue({ totalIn: 200000, totalOut: 75000 });
    vi.mocked(ledgerRepo.findByUserId).mockResolvedValue([makeEntry()]);
    vi.mocked(billRepo.findPendingBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findPaidBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(ledgerRepo.getMonthlySummaryByCurrency).mockResolvedValue([]);

    const result = await Effect.runPromise(
      getWalletDashboard("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(result.month).toBe("2026-05");
    expect(result.totalIn).toBe(200000);
    expect(result.totalOut).toBe(75000);
    expect(result.netBalance).toBe(125000); // 200000 - 75000
    expect(result.recentEntries).toHaveLength(1);
    expect(result.pendingBills).toHaveLength(0);
  });

  it("passes userId and month to all repo calls", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();

    vi.mocked(ledgerRepo.getMonthlySummary).mockResolvedValue({ totalIn: 0, totalOut: 0 });
    vi.mocked(ledgerRepo.findByUserId).mockResolvedValue([]);
    vi.mocked(billRepo.findPendingBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findPaidBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(ledgerRepo.getMonthlySummaryByCurrency).mockResolvedValue([]);

    await Effect.runPromise(
      getWalletDashboard("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(ledgerRepo.getMonthlySummary).toHaveBeenCalledWith("user-1", "2026-05");
    expect(ledgerRepo.findByUserId).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({ month: "2026-05", status: "confirmed" }),
    );
    expect(billRepo.findPendingBillCardsForMonth).toHaveBeenCalledWith("user-1", "2026-05", {
      type: "expense",
    });
    expect(billRepo.findPaidBillCardsForMonth).toHaveBeenCalledWith("user-1", "2026-05", {
      type: "expense",
    });
    expect(billRepo.findBillCardsForMonth).toHaveBeenCalledWith("user-1", "2026-05", {
      type: "income",
    });
  });

  it("only queries confirmed entries for the entries list (pending recurring-bill entries stay out)", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();

    vi.mocked(ledgerRepo.getMonthlySummary).mockResolvedValue({ totalIn: 0, totalOut: 0 });
    // repo returns only confirmed entries because of the status filter — simulate that
    const confirmedEntry = makeEntry({ status: LEDGER_ENTRY_STATUS.CONFIRMED });
    vi.mocked(ledgerRepo.findByUserId).mockResolvedValue([confirmedEntry]);
    vi.mocked(billRepo.findPendingBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findPaidBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(ledgerRepo.getMonthlySummaryByCurrency).mockResolvedValue([]);

    const result = await Effect.runPromise(
      getWalletDashboard("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    // The use case must pass status: "confirmed" so pending recurring-bill entries
    // don't appear in the entries list after an undo resets them to pending
    expect(ledgerRepo.findByUserId).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({ status: LEDGER_ENTRY_STATUS.CONFIRMED }),
    );
    expect(result.recentEntries).toHaveLength(1);
    expect(result.recentEntries[0]!.status).toBe(LEDGER_ENTRY_STATUS.CONFIRMED);
  });

  it("netBalance is negative when totalOut exceeds totalIn", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();

    vi.mocked(ledgerRepo.getMonthlySummary).mockResolvedValue({ totalIn: 10000, totalOut: 50000 });
    vi.mocked(ledgerRepo.findByUserId).mockResolvedValue([]);
    vi.mocked(billRepo.findPendingBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findPaidBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(ledgerRepo.getMonthlySummaryByCurrency).mockResolvedValue([]);

    const result = await Effect.runPromise(
      getWalletDashboard("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(result.netBalance).toBe(-40000);
  });

  it("returns paid bills and totals grouped by currency", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    const paidCard = {
      entryId: "entry-9",
      billEntryId: "bill-entry-9",
      billId: "bill-9",
      name: "Internet",
      category: "services",
      amount: 8990,
      baseAmount: 8990,
      currency: "PEN",
      dueDate: new Date("2026-05-10T00:00:00Z"),
      note: null,
      status: LEDGER_ENTRY_STATUS.CONFIRMED,
      paidAt: new Date("2026-05-09T00:00:00Z"),
    };

    vi.mocked(ledgerRepo.getMonthlySummary).mockResolvedValue({ totalIn: 200000, totalOut: 8990 });
    vi.mocked(ledgerRepo.findByUserId).mockResolvedValue([]);
    vi.mocked(billRepo.findPendingBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findPaidBillCardsForMonth).mockResolvedValue([paidCard]);
    vi.mocked(billRepo.findBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(ledgerRepo.getMonthlySummaryByCurrency).mockResolvedValue([
      { currency: "PEN", totalIn: 200000, totalOut: 8990 },
      { currency: "USD", totalIn: 0, totalOut: 500 },
    ]);

    const result = await Effect.runPromise(
      getWalletDashboard("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(billRepo.findPaidBillCardsForMonth).toHaveBeenCalledWith("user-1", "2026-05", {
      type: "expense",
    });
    expect(ledgerRepo.getMonthlySummaryByCurrency).toHaveBeenCalledWith("user-1", "2026-05");
    expect(result.paidBills).toEqual([paidCard]);
    expect(result.totalsByCurrency).toEqual([
      { currency: "PEN", totalIn: 200000, totalOut: 8990 },
      { currency: "USD", totalIn: 0, totalOut: 500 },
    ]);
    expect(result.totalIn).toBe(200000);
    expect(result.totalOut).toBe(8990);
  });

  it("returns expected income cards separately from expense bills", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    const incomeCard = {
      entryId: "entry-income",
      billEntryId: "bill-entry-income",
      billId: "bill-income",
      name: "Sueldo",
      category: "salary",
      amount: 300000,
      baseAmount: 300000,
      currency: "PEN",
      dueDate: new Date("2026-05-01T00:00:00Z"),
      note: null,
      status: LEDGER_ENTRY_STATUS.PENDING,
      paidAt: null,
    };
    const paidIncomeCard = {
      ...incomeCard,
      entryId: "entry-income-2",
      billEntryId: "bill-entry-income-2",
      status: LEDGER_ENTRY_STATUS.CONFIRMED,
      paidAt: new Date("2026-05-01T00:00:00Z"),
    };

    vi.mocked(ledgerRepo.getMonthlySummary).mockResolvedValue({ totalIn: 300000, totalOut: 0 });
    vi.mocked(ledgerRepo.findByUserId).mockResolvedValue([]);
    vi.mocked(billRepo.findPendingBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findPaidBillCardsForMonth).mockResolvedValue([]);
    vi.mocked(billRepo.findBillCardsForMonth).mockResolvedValue([incomeCard, paidIncomeCard]);
    vi.mocked(ledgerRepo.getMonthlySummaryByCurrency).mockResolvedValue([
      { currency: "PEN", totalIn: 300000, totalOut: 0 },
    ]);

    const result = await Effect.runPromise(
      getWalletDashboard("user-1", "2026-05").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(result.pendingBills).toEqual([]);
    expect(result.paidBills).toEqual([]);
    expect(result.expectedIncome).toEqual([incomeCard, paidIncomeCard]);
    expect(result.totalIn).toBe(300000);
  });
});
