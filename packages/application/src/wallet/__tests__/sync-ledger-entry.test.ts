import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { syncLedgerEntry, EntryNotFound, EntryNotSyncable } from "../sync-ledger-entry";
import { LedgerEntryRepo } from "../../services";
import { mockLedgerEntryRepo } from "../../__tests__/mocks/repos";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_SYNC_STATUS,
  LEDGER_ENTRY_STATUS,
} from "@rakoi/domain/constants";

const groupExpenseEntry = {
  id: "entry-1",
  userId: "user-1",
  type: "expense" as const,
  amount: 20000,
  currency: "PEN",
  category: "food",
  description: "Dinner split",
  date: new Date("2026-05-10"),
  receiptUrl: null,
  note: null,
  source: LEDGER_ENTRY_SOURCE.GROUP_EXPENSE,
  sourceId: "expense-1",
  syncStatus: LEDGER_SYNC_STATUS.OUT_OF_SYNC,
  status: LEDGER_ENTRY_STATUS.CONFIRMED,
  confirmedAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("syncLedgerEntry", () => {
  it("updates amount, copies the currency and marks syncStatus as SYNCED", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue(groupExpenseEntry);
    vi.mocked(repo.update).mockResolvedValue({
      ...groupExpenseEntry,
      amount: 15000,
      currency: "USD",
      syncStatus: LEDGER_SYNC_STATUS.SYNCED,
    });

    const result = await Effect.runPromise(
      syncLedgerEntry({ entryId: "entry-1", newAmount: 15000, currency: "USD" }, "user-1").pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, repo)),
      ),
    );

    expect(result.amount).toBe(15000);
    expect(result.currency).toBe("USD");
    expect(result.syncStatus).toBe(LEDGER_SYNC_STATUS.SYNCED);
    expect(repo.update).toHaveBeenCalledWith(
      "entry-1",
      expect.objectContaining({
        amount: 15000,
        currency: "USD",
        syncStatus: LEDGER_SYNC_STATUS.SYNCED,
      }),
    );
  });

  it("fails with EntryNotFound when entry does not exist", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(
      Effect.runPromise(
        syncLedgerEntry({ entryId: "missing", newAmount: 10000, currency: "PEN" }, "user-1").pipe(
          Effect.provide(Layer.succeed(LedgerEntryRepo, repo)),
        ),
      ),
    ).rejects.toBeInstanceOf(EntryNotFound);
  });

  it("fails with EntryNotFound when entry belongs to a different user", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue({ ...groupExpenseEntry, userId: "other-user" });

    await expect(
      Effect.runPromise(
        syncLedgerEntry({ entryId: "entry-1", newAmount: 10000, currency: "PEN" }, "user-1").pipe(
          Effect.provide(Layer.succeed(LedgerEntryRepo, repo)),
        ),
      ),
    ).rejects.toBeInstanceOf(EntryNotFound);
  });

  it("fails with EntryNotSyncable when entry source is not GROUP_EXPENSE", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue({
      ...groupExpenseEntry,
      source: LEDGER_ENTRY_SOURCE.MANUAL,
    });

    await expect(
      Effect.runPromise(
        syncLedgerEntry({ entryId: "entry-1", newAmount: 10000, currency: "PEN" }, "user-1").pipe(
          Effect.provide(Layer.succeed(LedgerEntryRepo, repo)),
        ),
      ),
    ).rejects.toBeInstanceOf(EntryNotSyncable);
  });
});
