import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { skipBillEntry } from "../skip-bill-entry";
import { mockLedgerEntryRepo } from "../../__tests__/mocks/repos";
import { LedgerEntryRepo } from "../../services";
import { EntryNotFound, EntryAlreadyConfirmed } from "../confirm-ledger-entry";

const makeLayer = (repo = mockLedgerEntryRepo()) => Layer.succeed(LedgerEntryRepo, repo);

const makePendingEntry = (overrides = {}) => ({
  id: "le_1",
  userId: "u_1",
  status: "pending",
  type: "expense",
  amount: 5000,
  currency: "PEN",
  category: "services",
  description: "Netflix",
  date: new Date(),
  source: "recurring_bill",
  sourceId: "rb_1",
  syncStatus: "detached",
  confirmedAt: null,
  receiptUrl: null,
  note: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe("skipBillEntry", () => {
  it("marks a pending entry as skipped", async () => {
    const repo = mockLedgerEntryRepo();
    const entry = makePendingEntry();
    vi.mocked(repo.findById).mockResolvedValue(entry as any);
    vi.mocked(repo.update).mockResolvedValue({ ...entry, status: "skipped" } as any);

    const result = await Effect.runPromise(
      skipBillEntry("le_1", "u_1").pipe(Effect.provide(makeLayer(repo))),
    );

    expect(result.status).toBe("skipped");
    expect(repo.update).toHaveBeenCalledWith("le_1", { status: "skipped" });
  });

  it("fails with EntryNotFound when entry does not exist", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(
      Effect.runPromise(skipBillEntry("le_bad", "u_1").pipe(Effect.provide(makeLayer(repo)))),
    ).rejects.toBeInstanceOf(EntryNotFound);
  });

  it("fails with EntryNotFound when entry belongs to a different user", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue(makePendingEntry({ userId: "u_other" }) as any);

    await expect(
      Effect.runPromise(skipBillEntry("le_1", "u_1").pipe(Effect.provide(makeLayer(repo)))),
    ).rejects.toBeInstanceOf(EntryNotFound);
  });

  it("fails with EntryAlreadyConfirmed when entry is already confirmed", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue(makePendingEntry({ status: "confirmed" }) as any);

    await expect(
      Effect.runPromise(skipBillEntry("le_1", "u_1").pipe(Effect.provide(makeLayer(repo)))),
    ).rejects.toBeInstanceOf(EntryAlreadyConfirmed);
  });

  it("fails with EntryAlreadyConfirmed when entry is already skipped", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue(makePendingEntry({ status: "skipped" }) as any);

    await expect(
      Effect.runPromise(skipBillEntry("le_1", "u_1").pipe(Effect.provide(makeLayer(repo)))),
    ).rejects.toBeInstanceOf(EntryAlreadyConfirmed);
  });
});
