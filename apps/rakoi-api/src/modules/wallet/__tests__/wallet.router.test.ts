/**
 * Tests for wallet router handlers: skipEntry, unskipEntry, deleteBill, listBills.
 *
 * Strategy:
 * - Mock `../../env` to avoid `cloudflare:workers` at module load.
 * - Mock `@rakoi/infra-db/client` so no real DB connection is created.
 * - Mock `@rakoi/infra-db/layers` (Effect layers — not invoked in the three handlers under test).
 * - Mock `@rakoi/infra-db/repositories` to intercept `RecurringBillRepository` constructor.
 * - Mock `@rakoi/application/wallet` to control `skipBillEntry`, while re-exporting real error classes.
 * - Mock `../../middleware/auth` with a passthrough so the router module loads cleanly.
 * - Access each procedure's raw handler via `procedure['~orpc'].handler` to bypass middleware.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Effect } from "effect";

// ── Real error classes (needed for `instanceof` checks inside the handlers) ──────
// Import before mocking so we get the real Data.TaggedError subclasses.
import {
  EntryNotFound,
  EntryAlreadyConfirmed,
  BillEntryNotFound,
  InvalidAmount,
  EntryNotSkipped,
} from "@rakoi/application/wallet";
import { createTransactionalClient } from "@rakoi/infra-db/client";

// ── Hoisted mocks ─────────────────────────────────────────────────────────────────
// These vi.mock calls are hoisted by Vitest to the top of the file before any imports.

vi.mock("../../../env", () => ({
  env: { DATABASE_URL: "postgresql://fake" },
}));

vi.mock("@rakoi/infra-db/client", () => ({
  db: {},
  createDatabaseClient: vi.fn(() => ({})),
  createTransactionalClient: vi.fn(() => ({ db: {}, pool: { end: vi.fn() } })),
}));

vi.mock("@rakoi/infra-db/layers", async () => {
  const { Layer } = await import("effect");
  const { LedgerEntryRepo, RecurringBillRepo, MemberRepo, GroupRepo, RecurringConfigRepo } =
    await import("@rakoi/application/services");
  // Return real Effect Layers backed by empty stub implementations.
  // Effect.provide succeeds even if the mocked skipBillEntry never actually accesses the layer,
  // because a Layer.succeed with a no-op impl satisfies the type-level requirement.
  const stubLedgerRepo = {} as unknown as InstanceType<typeof LedgerEntryRepo>;
  const stubBillRepo = {} as unknown as InstanceType<typeof RecurringBillRepo>;
  const stubMemberRepo = {} as unknown as InstanceType<typeof MemberRepo>;
  const stubGroupRepo = {} as unknown as InstanceType<typeof GroupRepo>;
  const stubConfigRepo = {} as unknown as InstanceType<typeof RecurringConfigRepo>;
  return {
    LedgerEntryRepoLive: vi.fn(() => Layer.succeed(LedgerEntryRepo, stubLedgerRepo)),
    RecurringBillRepoLive: vi.fn(() => Layer.succeed(RecurringBillRepo, stubBillRepo)),
    MemberRepoLive: vi.fn(() => Layer.succeed(MemberRepo, stubMemberRepo)),
    GroupRepoLive: vi.fn(() => Layer.succeed(GroupRepo, stubGroupRepo)),
    RecurringConfigRepoLive: vi.fn(() => Layer.succeed(RecurringConfigRepo, stubConfigRepo)),
  };
});

// billRepoMock is the shared mock object for RecurringBillRepository methods.
const billRepoMock = {
  findBillById: vi.fn(),
  softDeleteBill: vi.fn(),
  softDeleteBillEntries: vi.fn(),
  findAllBillsByUserId: vi.fn(),
};

const ledgerRepoMock = {
  softDeletePendingEntriesForBillEntries: vi.fn(),
};

vi.mock("@rakoi/infra-db/repositories", () => ({
  LedgerEntryRepository: vi.fn(() => ledgerRepoMock),
  RecurringBillRepository: vi.fn(() => billRepoMock),
  ExpenseRepository: vi.fn(() => ({})),
  GroupMemberRepository: vi.fn(() => ({})),
}));

// skipBillEntry mock — returns a resolved Effect by default; tests override as needed.
const skipBillEntryMock = vi.fn();
const unskipBillEntryMock = vi.fn();
const unconfirmBillEntryMock = vi.fn();
const updateBillEntryOverrideMock = vi.fn();
const ensureMonthlyBillEntriesMock = vi.fn();
const getWalletDashboardMock = vi.fn();
const createRecurringBillMock = vi.fn();
const createPaidRecurringBillMock = vi.fn();
const getGroupRecurringMock = vi.fn();

vi.mock("@rakoi/application/wallet", async () => {
  // Re-export the real error classes so instanceof checks in the router work correctly.
  const actual = await vi.importActual<typeof import("@rakoi/application/wallet")>(
    "@rakoi/application/wallet",
  );
  return {
    ...actual,
    skipBillEntry: (...args: unknown[]) => skipBillEntryMock(...args),
    unskipBillEntry: (...args: unknown[]) => unskipBillEntryMock(...args),
    unconfirmBillEntry: (...args: unknown[]) => unconfirmBillEntryMock(...args),
    updateBillEntryOverride: (...args: unknown[]) => updateBillEntryOverrideMock(...args),
    ensureMonthlyBillEntries: (...args: unknown[]) => ensureMonthlyBillEntriesMock(...args),
    getWalletDashboard: (...args: unknown[]) => getWalletDashboardMock(...args),
    createRecurringBill: (...args: unknown[]) => createRecurringBillMock(...args),
    createPaidRecurringBill: (...args: unknown[]) => createPaidRecurringBillMock(...args),
    getGroupRecurring: (...args: unknown[]) => getGroupRecurringMock(...args),
  };
});

vi.mock("../../../middleware/auth", () => ({
  // passthrough middleware — the handler tests call the raw handler fn directly,
  // so this mock is only needed so the router module loads without errors.
  authMiddleware: {
    "~orpc": { middlewares: [], inputValidationIndex: 0, outputValidationIndex: 0 },
  },
}));

// ── Module under test — imported AFTER all vi.mock declarations ──────────────────
const { walletRouter } = await import("../wallet.router");

// ── Helper: invoke a procedure's raw handler (bypasses all middleware) ────────────
type HandlerOptions = {
  input: unknown;
  context: { user: { id: string }; headers?: Headers };
};

function callHandler(
  procedure: { "~orpc": { handler: (opts: HandlerOptions) => Promise<unknown> } },
  opts: HandlerOptions,
) {
  return procedure["~orpc"].handler(opts);
}

// ── Shared context ─────────────────────────────────────────────────────────────────
const ctx = { user: { id: "u_1" } };

// ── Tests ──────────────────────────────────────────────────────────────────────────

describe("walletRouter handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ──────────────────────────────────────────────────────────────────────────────
  describe("skipEntry", () => {
    const skippedEntry = { id: "e_1", status: "SKIPPED", userId: "u_1" };

    it("returns skipped entry on success", async () => {
      skipBillEntryMock.mockReturnValue(Effect.succeed(skippedEntry));

      const result = await callHandler(walletRouter.skipEntry as never, {
        input: { id: "e_1" },
        context: ctx,
      });

      expect(result).toEqual({ data: skippedEntry, error: null });
      expect(skipBillEntryMock).toHaveBeenCalledWith("e_1", "u_1");
    });

    it("throws NOT_FOUND when EntryNotFound is thrown", async () => {
      skipBillEntryMock.mockReturnValue(Effect.fail(new EntryNotFound()));

      await expect(
        callHandler(walletRouter.skipEntry as never, { input: { id: "e_1" }, context: ctx }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("throws BAD_REQUEST when EntryAlreadyConfirmed is thrown", async () => {
      skipBillEntryMock.mockReturnValue(Effect.fail(new EntryAlreadyConfirmed()));

      await expect(
        callHandler(walletRouter.skipEntry as never, { input: { id: "e_1" }, context: ctx }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("throws INTERNAL_SERVER_ERROR on unknown error", async () => {
      skipBillEntryMock.mockReturnValue(Effect.die(new Error("unexpected db error")));

      await expect(
        callHandler(walletRouter.skipEntry as never, { input: { id: "e_1" }, context: ctx }),
      ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    });
  });

  // ──────────────────────────────────────────────────────────────────────────────
  describe("unskipEntry", () => {
    const pendingEntry = { id: "e_1", status: "pending", userId: "u_1" };

    const unskip = () =>
      callHandler(walletRouter.unskipEntry as never, { input: { id: "e_1" }, context: ctx });

    it("returns the restored entry on success", async () => {
      unskipBillEntryMock.mockReturnValue(Effect.succeed(pendingEntry));

      const result = await unskip();

      expect(result).toEqual({ data: pendingEntry, error: null });
      expect(unskipBillEntryMock).toHaveBeenCalledWith("e_1", "u_1");
    });

    it("throws NOT_FOUND when EntryNotFound is thrown", async () => {
      unskipBillEntryMock.mockReturnValue(Effect.fail(new EntryNotFound()));

      await expect(unskip()).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("throws BAD_REQUEST when EntryNotSkipped is thrown", async () => {
      unskipBillEntryMock.mockReturnValue(Effect.fail(new EntryNotSkipped()));

      await expect(unskip()).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("throws INTERNAL_SERVER_ERROR on unknown error", async () => {
      unskipBillEntryMock.mockReturnValue(Effect.die(new Error("unexpected db error")));

      await expect(unskip()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    });
  });

  // ──────────────────────────────────────────────────────────────────────────────
  describe("deleteBill", () => {
    const ownedBill = { id: "b_1", userId: "u_1", name: "Netflix" };

    it("soft-deletes bill, entries, and pending ledger entries on success", async () => {
      billRepoMock.findBillById.mockResolvedValue(ownedBill);
      billRepoMock.softDeleteBill.mockResolvedValue(undefined);
      billRepoMock.softDeleteBillEntries.mockResolvedValue({ ids: ["rbe_1", "rbe_2"] });
      ledgerRepoMock.softDeletePendingEntriesForBillEntries.mockResolvedValue(undefined);

      const result = await callHandler(walletRouter.deleteBill as never, {
        input: { id: "b_1" },
        context: ctx,
      });

      expect(result).toEqual({ data: { ok: true }, error: null });
      expect(billRepoMock.findBillById).toHaveBeenCalledWith("b_1");
      expect(billRepoMock.softDeleteBill).toHaveBeenCalledWith("b_1", "u_1");
      expect(billRepoMock.softDeleteBillEntries).toHaveBeenCalledWith("b_1");
      expect(ledgerRepoMock.softDeletePendingEntriesForBillEntries).toHaveBeenCalledWith([
        "rbe_1",
        "rbe_2",
      ]);
    });

    it("handles bill with no entries (empty ids array)", async () => {
      billRepoMock.findBillById.mockResolvedValue(ownedBill);
      billRepoMock.softDeleteBill.mockResolvedValue(undefined);
      billRepoMock.softDeleteBillEntries.mockResolvedValue({ ids: [] });
      ledgerRepoMock.softDeletePendingEntriesForBillEntries.mockResolvedValue(undefined);

      const result = await callHandler(walletRouter.deleteBill as never, {
        input: { id: "b_1" },
        context: ctx,
      });

      expect(result).toEqual({ data: { ok: true }, error: null });
      expect(ledgerRepoMock.softDeletePendingEntriesForBillEntries).toHaveBeenCalledWith([]);
    });

    it("throws NOT_FOUND when bill does not exist", async () => {
      billRepoMock.findBillById.mockResolvedValue(null);

      await expect(
        callHandler(walletRouter.deleteBill as never, { input: { id: "b_1" }, context: ctx }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });

      expect(billRepoMock.softDeleteBill).not.toHaveBeenCalled();
    });

    it("throws NOT_FOUND when bill belongs to different user", async () => {
      billRepoMock.findBillById.mockResolvedValue({ id: "b_1", userId: "other_user" });

      await expect(
        callHandler(walletRouter.deleteBill as never, { input: { id: "b_1" }, context: ctx }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });

      expect(billRepoMock.softDeleteBill).not.toHaveBeenCalled();
    });

    it("throws INTERNAL_SERVER_ERROR when softDeleteBill fails", async () => {
      billRepoMock.findBillById.mockResolvedValue(ownedBill);
      billRepoMock.softDeleteBill.mockRejectedValue(new Error("db crash"));
      // softDeleteBillEntries and ledgerRepo are intentionally not mocked — softDeleteBill rejects first,
      // so the handler never reaches the downstream calls.

      await expect(
        callHandler(walletRouter.deleteBill as never, { input: { id: "b_1" }, context: ctx }),
      ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    });
  });

  // ──────────────────────────────────────────────────────────────────────────────
  describe("unconfirmBillEntry", () => {
    it("returns { ok: true } on success", async () => {
      unconfirmBillEntryMock.mockReturnValue(Effect.succeed(undefined));

      const result = await callHandler(walletRouter.unconfirmBillEntry as never, {
        input: { id: "e_1" },
        context: ctx,
      });

      expect(result).toEqual({ data: { ok: true }, error: null });
      expect(unconfirmBillEntryMock).toHaveBeenCalledWith({ entryId: "e_1", userId: "u_1" });
    });

    it("throws NOT_FOUND when BillEntryNotFound is thrown", async () => {
      unconfirmBillEntryMock.mockReturnValue(Effect.fail(new BillEntryNotFound()));

      await expect(
        callHandler(walletRouter.unconfirmBillEntry as never, {
          input: { id: "e_1" },
          context: ctx,
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("throws INTERNAL_SERVER_ERROR on unknown error", async () => {
      unconfirmBillEntryMock.mockReturnValue(Effect.die(new Error("unexpected db error")));

      await expect(
        callHandler(walletRouter.unconfirmBillEntry as never, {
          input: { id: "e_1" },
          context: ctx,
        }),
      ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    });
  });

  // ──────────────────────────────────────────────────────────────────────────────
  describe("updateBillEntryOverride", () => {
    const updatedEntry = {
      id: "e_1",
      userId: "u_1",
      amountOverride: 5000,
      note: "adjusted",
    };

    it("returns the updated entry on success", async () => {
      updateBillEntryOverrideMock.mockReturnValue(Effect.succeed(updatedEntry));

      const result = await callHandler(walletRouter.updateBillEntryOverride as never, {
        input: { id: "e_1", amountOverride: 5000, note: "adjusted" },
        context: ctx,
      });

      expect(result).toEqual({ data: updatedEntry, error: null });
      expect(updateBillEntryOverrideMock).toHaveBeenCalledWith({
        billEntryId: "e_1",
        userId: "u_1",
        amountOverride: 5000,
        note: "adjusted",
      });
    });

    it("throws NOT_FOUND when BillEntryNotFound is thrown", async () => {
      updateBillEntryOverrideMock.mockReturnValue(Effect.fail(new BillEntryNotFound()));

      await expect(
        callHandler(walletRouter.updateBillEntryOverride as never, {
          input: { id: "e_1", amountOverride: 5000, note: null },
          context: ctx,
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("throws BAD_REQUEST when InvalidAmount is thrown", async () => {
      updateBillEntryOverrideMock.mockReturnValue(Effect.fail(new InvalidAmount()));

      await expect(
        callHandler(walletRouter.updateBillEntryOverride as never, {
          input: { id: "e_1", amountOverride: -100, note: null },
          context: ctx,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("throws INTERNAL_SERVER_ERROR on unknown error", async () => {
      updateBillEntryOverrideMock.mockReturnValue(Effect.die(new Error("db crash")));

      await expect(
        callHandler(walletRouter.updateBillEntryOverride as never, {
          input: { id: "e_1", amountOverride: 5000, note: null },
          context: ctx,
        }),
      ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    });
  });

  // ──────────────────────────────────────────────────────────────────────────────
  describe("listBills", () => {
    const bills = [
      { id: "b_1", userId: "u_1", name: "Netflix" },
      { id: "b_2", userId: "u_1", name: "Spotify" },
    ];

    it("returns all bills (calls findAllBillsByUserId, not findActiveBillsByUserId)", async () => {
      billRepoMock.findAllBillsByUserId.mockResolvedValue(bills);

      const result = await callHandler(walletRouter.listBills as never, {
        input: {},
        context: ctx,
      });

      expect(result).toEqual({ data: bills, error: null });
      expect(billRepoMock.findAllBillsByUserId).toHaveBeenCalledWith("u_1", { type: "expense" });
      // Ensures the correct method is used, not the active-only variant.
      expect(billRepoMock.findBillById).not.toHaveBeenCalled();
    });

    it("returns income bills when the type filter is income", async () => {
      billRepoMock.findAllBillsByUserId.mockResolvedValue(bills);

      await callHandler(walletRouter.listBills as never, {
        input: { type: "income" },
        context: ctx,
      });

      expect(billRepoMock.findAllBillsByUserId).toHaveBeenCalledWith("u_1", { type: "income" });
    });

    it("throws INTERNAL_SERVER_ERROR on repo error", async () => {
      billRepoMock.findAllBillsByUserId.mockRejectedValue(new Error("db error"));

      await expect(
        callHandler(walletRouter.listBills as never, { input: {}, context: ctx }),
      ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    });
  });

  // ──────────────────────────────────────────────────────────────────────────────
  describe("getDashboard", () => {
    beforeEach(() => {
      getWalletDashboardMock.mockReturnValue(Effect.succeed({}));
      ensureMonthlyBillEntriesMock.mockReturnValue(Effect.succeed(undefined));
    });

    it("calls ensureMonthlyBillEntries when input month equals current month", async () => {
      const now = new Date();
      const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

      await callHandler(walletRouter.getDashboard as never, {
        input: { month },
        context: ctx,
      });

      expect(ensureMonthlyBillEntriesMock).toHaveBeenCalledWith("u_1", month, {
        currentMonth: undefined,
      });
    });

    it("accepts a month that is current in Peru while UTC is already next month", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-04-01T01:00:00.000Z"));
      try {
        await callHandler(walletRouter.getDashboard as never, {
          input: { month: "2026-03" },
          context: ctx,
        });

        expect(ensureMonthlyBillEntriesMock).toHaveBeenCalledWith("u_1", "2026-03", {
          currentMonth: undefined,
        });
      } finally {
        vi.useRealTimers();
      }
    });

    it("does not call ensureMonthlyBillEntries for a past month", async () => {
      await callHandler(walletRouter.getDashboard as never, {
        input: { month: "2024-01" },
        context: ctx,
      });

      expect(ensureMonthlyBillEntriesMock).not.toHaveBeenCalled();
    });
  });

  describe("createBill", () => {
    const createdBill = { id: "b_1", userId: "u_1", name: "Internet" };

    it("creates a normal bill without opening a transaction when paidOn is absent", async () => {
      createRecurringBillMock.mockReturnValue(Effect.succeed(createdBill));

      const result = await callHandler(walletRouter.createBill as never, {
        input: {
          name: "Internet",
          amount: 8990,
          currency: "PEN",
          category: "services",
          dueDayOfMonth: 10,
        },
        context: ctx,
      });

      expect(result).toEqual({ data: createdBill, error: null });
      expect(createRecurringBillMock).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Internet", amount: 8990 }),
        "u_1",
      );
      expect(createTransactionalClient).not.toHaveBeenCalled();
    });

    it("passes the bill type to the create use case", async () => {
      createRecurringBillMock.mockReturnValue(Effect.succeed(createdBill));

      await callHandler(walletRouter.createBill as never, {
        input: {
          name: "Sueldo",
          amount: 300000,
          currency: "PEN",
          category: "salary",
          dueDayOfMonth: 1,
          type: "income",
        },
        context: ctx,
      });

      expect(createRecurringBillMock).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Sueldo", type: "income" }),
        "u_1",
      );
    });

    it("opens a transaction and closes the pool when paidOn is present", async () => {
      const poolEnd = vi.fn();
      const transaction = vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({}));
      vi.mocked(createTransactionalClient).mockReturnValueOnce({
        db: { transaction },
        pool: { end: poolEnd },
      } as never);
      createPaidRecurringBillMock.mockReturnValue(Effect.succeed(createdBill));

      const result = await callHandler(walletRouter.createBill as never, {
        input: {
          name: "Internet",
          amount: 8990,
          currency: "PEN",
          category: "services",
          dueDayOfMonth: 10,
          paidOn: new Date("2026-05-09T00:00:00.000Z"),
        },
        context: ctx,
      });

      expect(result).toEqual({ data: createdBill, error: null });
      expect(createTransactionalClient).toHaveBeenCalledWith("postgresql://fake");
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(createPaidRecurringBillMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Internet",
          amount: 8990,
          paidOn: new Date("2026-05-09T00:00:00.000Z"),
        }),
        "u_1",
      );
      expect(createRecurringBillMock).not.toHaveBeenCalled();
      expect(poolEnd).toHaveBeenCalledTimes(1);
    });

    it("closes the pool when the transaction fails", async () => {
      const poolEnd = vi.fn();
      const transaction = vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({}));
      vi.mocked(createTransactionalClient).mockReturnValueOnce({
        db: { transaction },
        pool: { end: poolEnd },
      } as never);
      createPaidRecurringBillMock.mockReturnValue(Effect.die(new Error("db failed")));

      await expect(
        callHandler(walletRouter.createBill as never, {
          input: {
            name: "Internet",
            amount: 8990,
            currency: "PEN",
            category: "services",
            dueDayOfMonth: 10,
            paidOn: new Date("2026-05-09T00:00:00.000Z"),
          },
          context: ctx,
        }),
      ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
      expect(poolEnd).toHaveBeenCalledTimes(1);
    });
  });

  describe("createBill recurring income with paidOn", () => {
    it("passes the bill type through the paid bill transaction path", async () => {
      const poolEnd = vi.fn();
      const transaction = vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({}));
      vi.mocked(createTransactionalClient).mockReturnValueOnce({
        db: { transaction },
        pool: { end: poolEnd },
      } as never);
      const createdBill = { id: "b_income", userId: "u_1", name: "Sueldo", type: "income" };
      createPaidRecurringBillMock.mockReturnValue(Effect.succeed(createdBill));

      await callHandler(walletRouter.createBill as never, {
        input: {
          name: "Sueldo",
          amount: 300000,
          currency: "PEN",
          category: "salary",
          dueDayOfMonth: 1,
          type: "income",
          paidOn: new Date("2026-05-01T00:00:00.000Z"),
        },
        context: ctx,
      });

      expect(createPaidRecurringBillMock).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Sueldo", type: "income" }),
        "u_1",
      );
    });
  });

  describe("getGroupRecurring", () => {
    const items = [
      {
        configId: "c_1",
        groupId: "g_1",
        groupName: "Depa",
        name: "Internet",
        amount: 9000,
        currency: "PEN",
        frequency: "monthly",
        userShare: 4500,
      },
    ];

    it("returns the user's recurring shares", async () => {
      getGroupRecurringMock.mockReturnValue(Effect.succeed(items));

      const result = await callHandler(walletRouter.getGroupRecurring as never, {
        input: {},
        context: ctx,
      });

      expect(result).toEqual({ data: items, error: null });
      expect(getGroupRecurringMock).toHaveBeenCalledWith("u_1");
    });

    it("throws INTERNAL_SERVER_ERROR on failure", async () => {
      getGroupRecurringMock.mockReturnValue(Effect.die(new Error("db error")));

      await expect(
        callHandler(walletRouter.getGroupRecurring as never, { input: {}, context: ctx }),
      ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    });
  });
});

describe("walletRouter getDashboard and the caller's month", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ensureMonthlyBillEntriesMock.mockReturnValue(Effect.succeed([]));
    getWalletDashboardMock.mockReturnValue(Effect.succeed({}));
    vi.useFakeTimers({ now: new Date("2026-06-01T06:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const read = (input: { month: string; currentMonth?: string }) =>
    callHandler(walletRouter.getDashboard as never, { input, context: ctx });

  it("tells the bill entries which month the caller is in", async () => {
    await read({ month: "2026-05", currentMonth: "2026-06" });

    expect(ensureMonthlyBillEntriesMock).toHaveBeenCalledWith("u_1", "2026-05", {
      currentMonth: "2026-06",
    });
  });

  it("ignores a month no time zone is in", async () => {
    await read({ month: "2026-05", currentMonth: "2030-01" });

    expect(ensureMonthlyBillEntriesMock).toHaveBeenCalledWith("u_1", "2026-05", {
      currentMonth: undefined,
    });
  });
});
