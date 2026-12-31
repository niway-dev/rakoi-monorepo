import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { confirmLedgerEntry, EntryNotFound, EntryAlreadyConfirmed } from "../confirm-ledger-entry";
import { LedgerEntryRepo, RecurringBillRepo } from "../../services";
import { mockLedgerEntryRepo, mockRecurringBillRepo } from "../../__tests__/mocks/repos";
import { LEDGER_ENTRY_SOURCE, LEDGER_ENTRY_STATUS } from "@rakoi/domain/constants";

const pendingEntry = {
  id: "entry-1",
  userId: "user-1",
  type: "expense" as const,
  amount: 30000,
  currency: "PEN",
  category: "services",
  description: "Accountant — May 2026",
  date: new Date("2026-05-15"),
  receiptUrl: null,
  note: null,
  source: LEDGER_ENTRY_SOURCE.RECURRING_BILL,
  sourceId: "bill-entry-1",
  syncStatus: "detached",
  status: LEDGER_ENTRY_STATUS.PENDING,
  confirmedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const pendingIncomeEntry = {
  ...pendingEntry,
  id: "entry-income-1",
  type: "income" as const,
  amount: 300000,
  category: "salary",
  description: "Sueldo — May 2026",
  sourceId: "bill-entry-income-1",
};

const makeBillEntry = (overrides: Record<string, unknown> = {}) => ({
  id: "bill-entry-income-1",
  recurringBillId: "bill-income-1",
  userId: "user-1",
  month: "2026-05",
  dueDate: new Date("2026-05-01"),
  paidAt: null,
  ledgerEntryId: null,
  amountOverride: null,
  note: null,
  createdAt: new Date(),
  ...overrides,
});

const makeBill = (overrides: Record<string, unknown> = {}) => ({
  id: "bill-income-1",
  userId: "user-1",
  name: "Sueldo",
  amount: 300000,
  currency: "PEN",
  category: "salary",
  type: "income" as const,
  dueDayOfMonth: 1,
  active: true,
  createdAt: new Date(),
  ...overrides,
});

const runConfirm = (
  input: Parameters<typeof confirmLedgerEntry>[0],
  ledgerRepo: ReturnType<typeof mockLedgerEntryRepo>,
  billRepo: ReturnType<typeof mockRecurringBillRepo>,
) =>
  Effect.runPromise(
    confirmLedgerEntry(input, "user-1").pipe(
      Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
      Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
    ),
  );

describe("confirmLedgerEntry", () => {
  it("transitions pending to confirmed and marks bill entry paid", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(pendingEntry);
    vi.mocked(ledgerRepo.update).mockResolvedValue({
      ...pendingEntry,
      status: LEDGER_ENTRY_STATUS.CONFIRMED,
      confirmedAt: new Date(),
      note: "Paid via transfer",
    });
    vi.mocked(billRepo.markEntryPaid).mockResolvedValue({} as any);

    const result = await Effect.runPromise(
      confirmLedgerEntry({ entryId: "entry-1", note: "Paid via transfer" }, "user-1").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(result.status).toBe(LEDGER_ENTRY_STATUS.CONFIRMED);
    expect(billRepo.markEntryPaid).toHaveBeenCalledWith(
      "bill-entry-1",
      expect.objectContaining({ ledgerEntryId: "entry-1" }),
    );
  });

  it("fails with EntryNotFound when entry does not exist", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(null);

    await expect(
      Effect.runPromise(
        confirmLedgerEntry({ entryId: "missing" }, "user-1").pipe(
          Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
          Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
        ),
      ),
    ).rejects.toBeInstanceOf(EntryNotFound);
  });

  it("confirms an income bill entry without an explicit amount using the month override", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(pendingIncomeEntry);
    vi.mocked(ledgerRepo.update).mockResolvedValue({
      ...pendingIncomeEntry,
      amount: 350000,
      status: LEDGER_ENTRY_STATUS.CONFIRMED,
      confirmedAt: new Date(),
    });
    vi.mocked(billRepo.findEntryById).mockResolvedValue(
      makeBillEntry({ amountOverride: 350000, note: "Sueldo neto" }) as any,
    );
    vi.mocked(billRepo.findBillById).mockResolvedValue(makeBill() as any);
    vi.mocked(billRepo.markEntryPaid).mockResolvedValue({} as any);

    const result = await runConfirm({ entryId: "entry-income-1" }, ledgerRepo, billRepo);

    expect(billRepo.findEntryById).toHaveBeenCalledWith("bill-entry-income-1");
    expect(ledgerRepo.update).toHaveBeenCalledWith(
      "entry-income-1",
      expect.objectContaining({ amount: 350000, status: LEDGER_ENTRY_STATUS.CONFIRMED }),
    );
    expect(result.amount).toBe(350000);
  });

  it("confirms an income bill entry without an explicit amount using the current bill amount", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(pendingIncomeEntry);
    vi.mocked(ledgerRepo.update).mockResolvedValue({
      ...pendingIncomeEntry,
      amount: 320000,
      status: LEDGER_ENTRY_STATUS.CONFIRMED,
      confirmedAt: new Date(),
    });
    vi.mocked(billRepo.findEntryById).mockResolvedValue(makeBillEntry() as any);
    vi.mocked(billRepo.findBillById).mockResolvedValue(makeBill({ amount: 320000 }) as any);
    vi.mocked(billRepo.markEntryPaid).mockResolvedValue({} as any);

    await runConfirm({ entryId: "entry-income-1" }, ledgerRepo, billRepo);

    expect(ledgerRepo.update).toHaveBeenCalledWith(
      "entry-income-1",
      expect.objectContaining({ amount: 320000 }),
    );
  });

  it("keeps an explicit amount when confirming an income bill entry with an override", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(pendingIncomeEntry);
    vi.mocked(ledgerRepo.update).mockResolvedValue({
      ...pendingIncomeEntry,
      amount: 370000,
      status: LEDGER_ENTRY_STATUS.CONFIRMED,
      confirmedAt: new Date(),
    });
    vi.mocked(billRepo.markEntryPaid).mockResolvedValue({} as any);

    await runConfirm({ entryId: "entry-income-1", amount: 370000 }, ledgerRepo, billRepo);

    expect(billRepo.findEntryById).not.toHaveBeenCalled();
    expect(ledgerRepo.update).toHaveBeenCalledWith(
      "entry-income-1",
      expect.objectContaining({ amount: 370000 }),
    );
  });

  it("leaves expense bill confirmation amounts unchanged when no amount is sent", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(pendingEntry);
    vi.mocked(ledgerRepo.update).mockResolvedValue({
      ...pendingEntry,
      status: LEDGER_ENTRY_STATUS.CONFIRMED,
      confirmedAt: new Date(),
    });
    vi.mocked(billRepo.markEntryPaid).mockResolvedValue({} as any);

    await runConfirm({ entryId: "entry-1" }, ledgerRepo, billRepo);

    expect(billRepo.findEntryById).not.toHaveBeenCalled();
    expect(billRepo.findBillById).not.toHaveBeenCalled();
    expect(vi.mocked(ledgerRepo.update).mock.calls[0]![1]).not.toHaveProperty("amount");
  });

  it("fails with EntryAlreadyConfirmed when entry is already confirmed", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue({
      ...pendingEntry,
      status: LEDGER_ENTRY_STATUS.CONFIRMED,
    });

    await expect(
      Effect.runPromise(
        confirmLedgerEntry({ entryId: "entry-1" }, "user-1").pipe(
          Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
          Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
        ),
      ),
    ).rejects.toBeInstanceOf(EntryAlreadyConfirmed);
  });
});
