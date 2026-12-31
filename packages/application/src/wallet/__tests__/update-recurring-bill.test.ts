import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { updateRecurringBill, BillNotFound } from "../update-recurring-bill";
import { RecurringBillRepo } from "../../services";
import { mockRecurringBillRepo } from "../../__tests__/mocks/repos";

const existingBill = {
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

describe("updateRecurringBill", () => {
  it("updates the bill and returns the updated bill", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.findBillById).mockResolvedValue(existingBill);
    vi.mocked(repo.updateBill).mockResolvedValue({ ...existingBill, amount: 4990 });

    const result = await Effect.runPromise(
      updateRecurringBill({ billId: "bill-1", amount: 4990 }, "user-1").pipe(
        Effect.provide(Layer.succeed(RecurringBillRepo, repo)),
      ),
    );

    expect(result.amount).toBe(4990);
    expect(repo.updateBill).toHaveBeenCalledWith(
      "bill-1",
      expect.objectContaining({ amount: 4990 }),
    );
  });

  it("fails with BillNotFound when bill does not exist", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.findBillById).mockResolvedValue(null);

    await expect(
      Effect.runPromise(
        updateRecurringBill({ billId: "missing" }, "user-1").pipe(
          Effect.provide(Layer.succeed(RecurringBillRepo, repo)),
        ),
      ),
    ).rejects.toBeInstanceOf(BillNotFound);
  });

  it("fails with BillNotFound when bill belongs to a different user", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.findBillById).mockResolvedValue({ ...existingBill, userId: "other-user" });

    await expect(
      Effect.runPromise(
        updateRecurringBill({ billId: "bill-1", name: "New name" }, "user-1").pipe(
          Effect.provide(Layer.succeed(RecurringBillRepo, repo)),
        ),
      ),
    ).rejects.toBeInstanceOf(BillNotFound);
  });

  it("can deactivate a bill", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.findBillById).mockResolvedValue(existingBill);
    vi.mocked(repo.updateBill).mockResolvedValue({ ...existingBill, active: false });

    const result = await Effect.runPromise(
      updateRecurringBill({ billId: "bill-1", active: false }, "user-1").pipe(
        Effect.provide(Layer.succeed(RecurringBillRepo, repo)),
      ),
    );

    expect(result.active).toBe(false);
    expect(repo.updateBill).toHaveBeenCalledWith(
      "bill-1",
      expect.objectContaining({ active: false }),
    );
  });
});
