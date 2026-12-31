import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { unskipBillEntry, EntryNotSkipped } from "../unskip-bill-entry";
import { mockLedgerEntryRepo } from "../../__tests__/mocks/repos";
import { LedgerEntryRepo } from "../../services";
import { EntryNotFound } from "../confirm-ledger-entry";

const makeLayer = (repo = mockLedgerEntryRepo()) => Layer.succeed(LedgerEntryRepo, repo);

const makeSkippedEntry = (overrides = {}) => ({
  id: "le_1",
  userId: "u_1",
  status: "skipped",
  type: "expense",
  amount: 5000,
  currency: "PEN",
  category: "services",
  description: "Netflix",
  date: new Date(),
  source: "recurring_bill",
  sourceId: "rbe_1",
  syncStatus: "detached",
  confirmedAt: null,
  receiptUrl: null,
  note: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const run = (repo: ReturnType<typeof mockLedgerEntryRepo>, entryId = "le_1", userId = "u_1") =>
  Effect.runPromise(unskipBillEntry(entryId, userId).pipe(Effect.provide(makeLayer(repo))));

describe("unskipBillEntry", () => {
  it("restores a skipped entry to pending", async () => {
    const repo = mockLedgerEntryRepo();
    const entry = makeSkippedEntry();
    vi.mocked(repo.findById).mockResolvedValue(entry as any);
    vi.mocked(repo.update).mockResolvedValue({ ...entry, status: "pending" } as any);

    const result = await run(repo);

    expect(result.status).toBe("pending");
    expect(repo.update).toHaveBeenCalledWith("le_1", { status: "pending" });
  });

  it("fails with EntryNotFound when entry does not exist", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(run(repo, "le_bad")).rejects.toBeInstanceOf(EntryNotFound);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it("fails with EntryNotFound when entry belongs to a different user", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.findById).mockResolvedValue(makeSkippedEntry({ userId: "u_other" }) as any);

    await expect(run(repo)).rejects.toBeInstanceOf(EntryNotFound);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it.each(["pending", "confirmed"])(
    "fails with EntryNotSkipped when entry is %s",
    async (status) => {
      const repo = mockLedgerEntryRepo();
      vi.mocked(repo.findById).mockResolvedValue(makeSkippedEntry({ status }) as any);

      await expect(run(repo)).rejects.toBeInstanceOf(EntryNotSkipped);
      expect(repo.update).not.toHaveBeenCalled();
    },
  );
});
