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
