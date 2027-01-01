import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createRecurringBill } from "../create-recurring-bill";
import { RecurringBillRepo } from "../../services";
import { mockRecurringBillRepo } from "../../__tests__/mocks/repos";

const makeBill = (overrides = {}) => ({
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
  ...overrides,
});

describe("createRecurringBill", () => {
  it("creates a recurring bill and returns it", async () => {
    const repo = mockRecurringBillRepo();
    const bill = makeBill();
    vi.mocked(repo.createBill).mockResolvedValue(bill);

    const result = await Effect.runPromise(
      createRecurringBill(
        {
          name: "Netflix",
          amount: 3990,
          currency: "PEN",
          category: "entertainment",
          dueDayOfMonth: 15,
        },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(RecurringBillRepo, repo))),
    );

    expect(result.id).toBe("bill-1");
    expect(result.userId).toBe("user-1");
    expect(result.name).toBe("Netflix");
    expect(repo.createBill).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        name: "Netflix",
        amount: 3990,
        currency: "PEN",
        category: "entertainment",
        dueDayOfMonth: 15,
      }),
    );
  });

  it("trims whitespace from name", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.createBill).mockResolvedValue(makeBill({ name: "Spotify" }));

    await Effect.runPromise(
      createRecurringBill(
        {
          name: "  Spotify  ",
          amount: 1990,
          currency: "PEN",
          category: "entertainment",
          dueDayOfMonth: 1,
        },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(RecurringBillRepo, repo))),
    );

    expect(repo.createBill).toHaveBeenCalledWith(expect.objectContaining({ name: "Spotify" }));
  });

  it("clamps dueDayOfMonth to 1–31 range", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.createBill).mockResolvedValue(makeBill({ dueDayOfMonth: 31 }));

    await Effect.runPromise(
      createRecurringBill(
        { name: "Bill", amount: 100, currency: "PEN", category: "other", dueDayOfMonth: 99 },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(RecurringBillRepo, repo))),
    );

    expect(repo.createBill).toHaveBeenCalledWith(expect.objectContaining({ dueDayOfMonth: 31 }));
  });

  it("passes active: false to repo when explicitly provided", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.createBill).mockResolvedValue(makeBill({ active: false }));

    await Effect.runPromise(
      createRecurringBill(
        {
          name: "Inactive Bill",
          amount: 500,
          currency: "PEN",
          category: "services",
          dueDayOfMonth: 1,
          active: false,
        },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(RecurringBillRepo, repo))),
    );

    expect(repo.createBill).toHaveBeenCalledWith(expect.objectContaining({ active: false }));
  });

  it("passes active: true to repo when explicitly provided", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.createBill).mockResolvedValue(makeBill());

    await Effect.runPromise(
      createRecurringBill(
        {
          name: "Active Bill",
          amount: 500,
          currency: "PEN",
          category: "services",
          dueDayOfMonth: 1,
          active: true,
        },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(RecurringBillRepo, repo))),
    );

    expect(repo.createBill).toHaveBeenCalledWith(expect.objectContaining({ active: true }));
  });

  it("passes type: income to the repo for a recurring income", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.createBill).mockResolvedValue(
      makeBill({ type: "income", name: "Sueldo", category: "salary" }),
    );

    await Effect.runPromise(
      createRecurringBill(
        {
          name: "Sueldo",
          amount: 300000,
          currency: "PEN",
          category: "salary",
          dueDayOfMonth: 1,
          type: "income",
        },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(RecurringBillRepo, repo))),
    );

    expect(repo.createBill).toHaveBeenCalledWith(expect.objectContaining({ type: "income" }));
  });

  it("omits type from the repo call when not provided so the database default applies", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.createBill).mockResolvedValue(makeBill());

    await Effect.runPromise(
      createRecurringBill(
        { name: "Bill", amount: 500, currency: "PEN", category: "services", dueDayOfMonth: 1 },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(RecurringBillRepo, repo))),
    );

    const callArg = vi.mocked(repo.createBill).mock.calls[0]![0];
    expect(callArg).not.toHaveProperty("type");
  });

  it("omits active from repo call when not provided", async () => {
    const repo = mockRecurringBillRepo();
    vi.mocked(repo.createBill).mockResolvedValue(makeBill());

    await Effect.runPromise(
      createRecurringBill(
        { name: "Bill", amount: 500, currency: "PEN", category: "services", dueDayOfMonth: 1 },
        "user-1",
      ).pipe(Effect.provide(Layer.succeed(RecurringBillRepo, repo))),
    );

    const callArg = vi.mocked(repo.createBill).mock.calls[0]![0];
    expect(callArg).not.toHaveProperty("active");
  });
});
