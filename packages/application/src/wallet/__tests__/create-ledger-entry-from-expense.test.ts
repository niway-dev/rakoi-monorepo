import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createLedgerEntryFromExpense } from "../create-ledger-entry-from-expense";
import { LedgerEntryRepo } from "../../services";
import { mockLedgerEntryRepo } from "../../__tests__/mocks/repos";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_SYNC_STATUS,
  LEDGER_ENTRY_STATUS,
  LEDGER_CATEGORY,
} from "@rakoi/domain/constants";

const makeMockEntry = (overrides = {}) => ({
  id: "entry-1",
  userId: "user-1",
  type: "expense" as const,
  amount: 6000,
  currency: "USD",
  category: LEDGER_CATEGORY.GROUP_EXPENSE,
  description: "Dinner with friends",
  date: new Date("2026-05-05"),
  receiptUrl: null,
  note: null,
  source: LEDGER_ENTRY_SOURCE.GROUP_EXPENSE,
  sourceId: "expense-xyz",
  syncStatus: LEDGER_SYNC_STATUS.SYNCED,
  status: LEDGER_ENTRY_STATUS.CONFIRMED,
  confirmedAt: new Date("2026-05-05"),
  createdAt: new Date("2026-05-05"),
  updatedAt: new Date("2026-05-05"),
  ...overrides,
});

describe("createLedgerEntryFromExpense", () => {
  it("creates a synced confirmed entry using the split amount", async () => {
    const repo = mockLedgerEntryRepo();
    vi.mocked(repo.create).mockResolvedValue(makeMockEntry());

    const result = await Effect.runPromise(
      createLedgerEntryFromExpense(
        {
          expenseId: "expense-xyz",
          splitAmount: 6000,
          currency: "USD",
          description: "Dinner with friends",
          date: new Date("2026-05-05"),
        },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(LedgerEntryRepo, repo))),
    );

    expect(result?.source).toBe(LEDGER_ENTRY_SOURCE.GROUP_EXPENSE);
    expect(result?.sourceId).toBe("expense-xyz");
    expect(result?.syncStatus).toBe(LEDGER_SYNC_STATUS.SYNCED);
    expect(result?.amount).toBe(6000);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 6000, syncStatus: LEDGER_SYNC_STATUS.SYNCED }),
    );
  });

  it("does not call repo.create when splitAmount is 0", async () => {
    const repo = mockLedgerEntryRepo();

    const result = await Effect.runPromise(
      createLedgerEntryFromExpense(
        {
          expenseId: "exp-1",
          splitAmount: 0,
          currency: "PEN",
          description: "Test",
          date: new Date(),
        },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(LedgerEntryRepo, repo))),
    );

    expect(result).toBeNull();
    expect(repo.create).not.toHaveBeenCalled();
  });
});
