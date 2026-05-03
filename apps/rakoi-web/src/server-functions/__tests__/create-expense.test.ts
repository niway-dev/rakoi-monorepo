import { describe, it, expect, vi, beforeEach } from "vitest";
import { Effect } from "effect";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validator: ((input: unknown) => unknown) | undefined;
    const builder = {
      inputValidator(fn: (input: unknown) => unknown) {
        validator = fn;
        return builder;
      },
      handler(fn: (ctx: { data: unknown }) => Promise<unknown>) {
        return async ({ data }: { data: unknown }) => {
          const validated = validator ? validator(data) : data;
          return fn({ data: validated });
        };
      },
    };
    return builder;
  },
}));
vi.mock("@rakoi/infra-db/client", () => ({ createDatabaseClient: () => ({}) }));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

const requireAuthMock = vi.fn().mockResolvedValue({ user: { id: "u1", name: "Alice" } });
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: (...a: unknown[]) => requireAuthMock(...a),
}));

const createExpenseUseCaseMock = vi.fn();
vi.mock("@rakoi/application/expenses", () => ({
  createExpense: (...a: unknown[]) => createExpenseUseCaseMock(...a),
}));

const memberRepoMock = { getActiveMembers: vi.fn().mockResolvedValue([]) };
const groupRepoMock = { findById: vi.fn().mockResolvedValue({ id: "g1", name: "Trip" }) };
const expenseRepoMock = { create: vi.fn() };
const notificationRepoMock = {
  findRecentUnreadByType: vi.fn().mockResolvedValue([]),
  createMany: vi.fn().mockResolvedValue(undefined),
  update: vi.fn().mockResolvedValue(undefined),
};
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupRepository: vi.fn(() => groupRepoMock),
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  ExpenseRepository: vi.fn(() => expenseRepoMock),
  NotificationRepository: vi.fn(() => notificationRepoMock),
  GroupInviteRepository: vi.fn(() => ({})),
  PaymentRepository: vi.fn(() => ({})),
  SettlementRepository: vi.fn(() => ({})),
  BalanceRepository: vi.fn(() => ({})),
  BillingPeriodRepository: vi.fn(() => ({})),
  RecurringConfigRepository: vi.fn(() => ({})),
}));

import { createExpense } from "../create-expense";

const validInput = {
  groupId: "g1",
  description: "Dinner",
  amount: 1000,
  payers: [{ memberId: "m1", amount: 1000 }],
  splits: [{ memberId: "m1", amount: 1000 }],
};

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  memberRepoMock.getActiveMembers.mockResolvedValue([]);
  groupRepoMock.findById.mockResolvedValue({ id: "g1", name: "Trip" });
  notificationRepoMock.findRecentUnreadByType.mockResolvedValue([]);
  notificationRepoMock.createMany.mockResolvedValue(undefined);
  notificationRepoMock.update.mockResolvedValue(undefined);
});

describe("createExpense — auth", () => {
  it("returns error when requireAuth rejects", async () => {
    requireAuthMock.mockRejectedValueOnce(new Error("no session"));
    createExpenseUseCaseMock.mockReturnValue(Effect.succeed({ id: "e1" }));
    const result = await createExpense({ data: validInput });
    expect(result.error).not.toBeNull();
  });
});

describe("createExpense — input validation", () => {
  it("rejects amount <= 0", async () => {
    await expect(
      createExpense({
        data: { ...validInput, amount: 0, payers: [{ memberId: "m1", amount: 0 }] },
      }),
    ).rejects.toThrow();
  });

  it("rejects empty description", async () => {
    await expect(createExpense({ data: { ...validInput, description: "   " } })).rejects.toThrow();
  });

  it("rejects empty payers array", async () => {
    await expect(createExpense({ data: { ...validInput, payers: [] } })).rejects.toThrow();
  });

  it("rejects when payer amounts do not sum to expense amount", async () => {
    await expect(
      createExpense({
        data: {
          ...validInput,
          payers: [{ memberId: "m1", amount: 500 }],
        },
      }),
    ).rejects.toThrow(/payer amounts must equal/i);
  });

  it("rejects when split amounts differ from total by more than 1", async () => {
    await expect(
      createExpense({
        data: {
          ...validInput,
          splits: [{ memberId: "m1", amount: 500 }],
        },
      }),
    ).rejects.toThrow(/split amounts must equal/i);
  });
});

describe("createExpense — happy paths", () => {
  it("calls use case and returns data on success", async () => {
    createExpenseUseCaseMock.mockReturnValue(Effect.succeed({ id: "e1" }));
    const result = await createExpense({ data: validInput });
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ id: "e1" });
    expect(createExpenseUseCaseMock).toHaveBeenCalledTimes(1);
  });

  it("returns error when use case fails with NotMember", async () => {
    const { NotMember } = await import("@rakoi/application/errors");
    createExpenseUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));
    const result = await createExpense({ data: validInput });
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("handles a multi-payer expense correctly", async () => {
    createExpenseUseCaseMock.mockReturnValue(Effect.succeed({ id: "e2" }));
    const result = await createExpense({
      data: {
        groupId: "g1",
        description: "Hotel",
        amount: 2000,
        payers: [
          { memberId: "m1", amount: 1000 },
          { memberId: "m2", amount: 1000 },
        ],
        splits: [
          { memberId: "m1", amount: 1000 },
          { memberId: "m2", amount: 1000 },
        ],
      },
    });
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ id: "e2" });
  });

  it("handles an extras-mode expense", async () => {
    createExpenseUseCaseMock.mockReturnValue(Effect.succeed({ id: "e3" }));
    const result = await createExpense({
      data: {
        groupId: "g1",
        description: "Extras lunch",
        amount: 1500,
        splitType: "extras",
        payers: [{ memberId: "m1", amount: 1500 }],
        splits: [
          { memberId: "m1", amount: 800, extraAmount: 300 },
          { memberId: "m2", amount: 700, extraAmount: 0 },
        ],
      },
    });
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ id: "e3" });
  });
});
