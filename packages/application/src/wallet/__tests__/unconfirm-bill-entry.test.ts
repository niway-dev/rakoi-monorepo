import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { unconfirmBillEntry, BillEntryNotFound } from "../unconfirm-bill-entry";
import { mockLedgerEntryRepo, mockRecurringBillRepo } from "../../__tests__/mocks/repos";
import { LedgerEntryRepo, RecurringBillRepo } from "../../services";

const makeLayer = (ledgerRepo = mockLedgerEntryRepo(), billRepo = mockRecurringBillRepo()) =>
  Layer.mergeAll(
    Layer.succeed(LedgerEntryRepo, ledgerRepo),
    Layer.succeed(RecurringBillRepo, billRepo),
  );

const makePaidEntry = (overrides = {}) => ({
  id: "le_1",
  userId: "u_1",
  status: "confirmed",
  type: "expense",
  amount: 10000,
  currency: "PEN",
  category: "services",
  description: "test — May 2026",
  date: new Date(),
  source: "recurring_bill",
  sourceId: "rbe_1",
  syncStatus: "detached",
  confirmedAt: new Date(),
  receiptUrl: null,
  note: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe("unconfirmBillEntry", () => {
  it("unconfirms the bill entry and resets the ledger entry to pending without deleting it", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(makePaidEntry() as any);
    vi.mocked(billRepo.unconfirmBillEntry).mockResolvedValue(undefined);
    vi.mocked(ledgerRepo.resetLedgerEntryToPending).mockResolvedValue(undefined);

    await Effect.runPromise(
      unconfirmBillEntry({ entryId: "le_1", userId: "u_1" }).pipe(
        Effect.provide(makeLayer(ledgerRepo, billRepo)),
      ),
    );

    expect(billRepo.unconfirmBillEntry).toHaveBeenCalledWith("rbe_1", "u_1");
    expect(ledgerRepo.resetLedgerEntryToPending).toHaveBeenCalledWith("le_1", "u_1");
    expect(ledgerRepo.deleteLedgerEntry).not.toHaveBeenCalled();
  });

  it("fails with BillEntryNotFound when ledger entry does not exist", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(null);

    await expect(
      Effect.runPromise(
        unconfirmBillEntry({ entryId: "le_bad", userId: "u_1" }).pipe(
          Effect.provide(makeLayer(ledgerRepo)),
        ),
      ),
    ).rejects.toBeInstanceOf(BillEntryNotFound);
  });

  it("fails with BillEntryNotFound when entry belongs to a different user", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(makePaidEntry({ userId: "u_other" }) as any);

    await expect(
      Effect.runPromise(
        unconfirmBillEntry({ entryId: "le_1", userId: "u_1" }).pipe(
          Effect.provide(makeLayer(ledgerRepo)),
        ),
      ),
    ).rejects.toBeInstanceOf(BillEntryNotFound);
  });

  it("resets a skipped bill entry back to pending (un-skip)", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    const billRepo = mockRecurringBillRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(makePaidEntry({ status: "skipped" }) as any);
    vi.mocked(billRepo.unconfirmBillEntry).mockResolvedValue(undefined);
    vi.mocked(ledgerRepo.resetLedgerEntryToPending).mockResolvedValue(undefined);

    await Effect.runPromise(
      unconfirmBillEntry({ entryId: "le_1", userId: "u_1" }).pipe(
        Effect.provide(makeLayer(ledgerRepo, billRepo)),
      ),
    );

    expect(billRepo.unconfirmBillEntry).toHaveBeenCalledWith("rbe_1", "u_1");
    expect(ledgerRepo.resetLedgerEntryToPending).toHaveBeenCalledWith("le_1", "u_1");
  });

  it("fails with BillEntryNotFound when entry is not from a recurring bill", async () => {
    const ledgerRepo = mockLedgerEntryRepo();
    vi.mocked(ledgerRepo.findById).mockResolvedValue(
      makePaidEntry({ source: "manual", sourceId: null }) as any,
    );

    await expect(
      Effect.runPromise(
        unconfirmBillEntry({ entryId: "le_1", userId: "u_1" }).pipe(
          Effect.provide(makeLayer(ledgerRepo)),
        ),
      ),
    ).rejects.toBeInstanceOf(BillEntryNotFound);
  });
});
