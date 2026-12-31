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
  createdAt: new Date(),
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
    vi.mocked(billRepo.findEntryByBillAndMonth).mockResolvedValue(null);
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

  it("is idempotent: skips creation when entry already exists for the month", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();

    vi.mocked(billRepo.findActiveBillsByUserId).mockResolvedValue([activeBill]);
    vi.mocked(billRepo.findEntryByBillAndMonth).mockResolvedValue(createdBillEntry);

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
