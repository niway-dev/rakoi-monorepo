import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { updateBillEntryOverride, InvalidAmount } from "../update-bill-entry-override";
import { BillEntryNotFound } from "../unconfirm-bill-entry";
import { mockRecurringBillRepo } from "../../__tests__/mocks/repos";
import { RecurringBillRepo } from "../../services";

const makeLayer = (billRepo = mockRecurringBillRepo()) =>
  Layer.succeed(RecurringBillRepo, billRepo);

const makeEntry = (overrides = {}) => ({
  id: "rbe_1",
  recurringBillId: "rb_1",
  userId: "u_1",
  month: "2026-05",
  dueDate: new Date(),
  paidAt: null,
  ledgerEntryId: "le_1",
  amountOverride: null,
  note: null,
  createdAt: new Date(),
  ...overrides,
});

describe("updateBillEntryOverride", () => {
  it("saves amountOverride and note on the bill entry", async () => {
    const billRepo = mockRecurringBillRepo();
    vi.mocked(billRepo.updateBillEntryOverride).mockResolvedValue(
      makeEntry({ amountOverride: 11000, note: "raised fee" }) as any,
    );

    const result = await Effect.runPromise(
      updateBillEntryOverride({
        billEntryId: "rbe_1",
        userId: "u_1",
        amountOverride: 11000,
        note: "raised fee",
      }).pipe(Effect.provide(makeLayer(billRepo))),
    );

    expect(billRepo.updateBillEntryOverride).toHaveBeenCalledWith(
      "rbe_1",
      "u_1",
      11000,
      "raised fee",
    );
    expect(result.amountOverride).toBe(11000);
    expect(result.note).toBe("raised fee");
  });

  it("accepts null amountOverride to clear override", async () => {
    const billRepo = mockRecurringBillRepo();
    vi.mocked(billRepo.updateBillEntryOverride).mockResolvedValue(
      makeEntry({ amountOverride: null, note: null }) as any,
    );

    const result = await Effect.runPromise(
      updateBillEntryOverride({
        billEntryId: "rbe_1",
        userId: "u_1",
        amountOverride: null,
        note: null,
      }).pipe(Effect.provide(makeLayer(billRepo))),
    );

    expect(result.amountOverride).toBeNull();
  });

  it("fails with InvalidAmount when amountOverride is zero", async () => {
    await expect(
      Effect.runPromise(
        updateBillEntryOverride({
          billEntryId: "rbe_1",
          userId: "u_1",
          amountOverride: 0,
          note: null,
        }).pipe(Effect.provide(makeLayer())),
      ),
    ).rejects.toBeInstanceOf(InvalidAmount);
  });

  it("fails with InvalidAmount when amountOverride is negative", async () => {
    await expect(
      Effect.runPromise(
        updateBillEntryOverride({
          billEntryId: "rbe_1",
          userId: "u_1",
          amountOverride: -500,
          note: null,
        }).pipe(Effect.provide(makeLayer())),
      ),
    ).rejects.toBeInstanceOf(InvalidAmount);
  });

  it("fails with BillEntryNotFound when repo throws not found", async () => {
    const billRepo = mockRecurringBillRepo();
    vi.mocked(billRepo.updateBillEntryOverride).mockRejectedValue(
      new Error("Bill entry not found"),
    );

    await expect(
      Effect.runPromise(
        updateBillEntryOverride({
          billEntryId: "rbe_bad",
          userId: "u_1",
          amountOverride: 5000,
          note: null,
        }).pipe(Effect.provide(makeLayer(billRepo))),
      ),
    ).rejects.toBeInstanceOf(BillEntryNotFound);
  });
});
