import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createLedgerEntry } from "../create-ledger-entry";
import { LedgerEntryRepo } from "../../services";
import { mockLedgerEntryRepo } from "../../__tests__/mocks/repos";
import {
  LEDGER_CATEGORY,
  LEDGER_ENTRY_SOURCE,
  LEDGER_SYNC_STATUS,
  LEDGER_ENTRY_STATUS,
} from "@rakoi/domain/constants";

const makeMockEntry = (overrides = {}) => ({
  id: "entry-1",
  userId: "user-1",
  type: "expense" as const,
  amount: 5000,
  currency: "PEN",
  category: LEDGER_CATEGORY.FOOD,
  description: "Lunch",
  date: new Date("2026-05-06"),
  receiptUrl: null,
  note: null,
  source: LEDGER_ENTRY_SOURCE.MANUAL,
  sourceId: null,
  syncStatus: LEDGER_SYNC_STATUS.DETACHED,
  status: LEDGER_ENTRY_STATUS.CONFIRMED,
  confirmedAt: new Date("2026-05-06"),
  createdAt: new Date("2026-05-06"),
  updatedAt: new Date("2026-05-06"),
  ...overrides,
});

describe("createLedgerEntry", () => {
  it("creates a confirmed manual expense entry", async () => {
    const repo = mockLedgerEntryRepo();
    const mockEntry = makeMockEntry();
    vi.mocked(repo.create).mockResolvedValue(mockEntry);

    const layer = Layer.succeed(LedgerEntryRepo, repo);

    const result = await Effect.runPromise(
      createLedgerEntry(
        {
          type: "expense",
          amount: 5000,
          currency: "PEN",
          category: LEDGER_CATEGORY.FOOD,
          description: "Lunch",
          date: new Date("2026-05-06"),
        },
        "user-1",
      ).pipe(Effect.provide(layer)),
    );

    expect(result.status).toBe(LEDGER_ENTRY_STATUS.CONFIRMED);
    expect(result.source).toBe(LEDGER_ENTRY_SOURCE.MANUAL);
    expect(result.syncStatus).toBe(LEDGER_SYNC_STATUS.DETACHED);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-1", amount: 5000, type: "expense" }),
    );
  });

  it("creates a confirmed manual income entry", async () => {
    const repo = mockLedgerEntryRepo();
    const mockEntry = makeMockEntry({
      type: "income",
      amount: 200000,
      category: LEDGER_CATEGORY.SALARY,
    });
    vi.mocked(repo.create).mockResolvedValue(mockEntry);

    const layer = Layer.succeed(LedgerEntryRepo, repo);

    const result = await Effect.runPromise(
      createLedgerEntry(
        {
          type: "income",
          amount: 200000,
          currency: "PEN",
          category: LEDGER_CATEGORY.SALARY,
          description: "May salary",
          date: new Date("2026-05-01"),
        },
        "user-1",
      ).pipe(Effect.provide(layer)),
    );

    expect(result.type).toBe("income");
    expect(result.amount).toBe(200000);
  });
});
