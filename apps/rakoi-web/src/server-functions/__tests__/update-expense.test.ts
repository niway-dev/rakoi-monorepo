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

const updateExpenseUseCaseMock = vi.fn();
vi.mock("@rakoi/application/expenses", () => ({
  updateExpense: (...a: unknown[]) => updateExpenseUseCaseMock(...a),
}));

const memberRepoMock = {
  getActiveMembers: vi.fn().mockResolvedValue([]),
  verifyActiveMembership: vi.fn(),
};
const groupRepoMock = {
  findById: vi.fn().mockResolvedValue({ id: "g1", name: "Trip" }),
};
const expenseRepoMock = {
  update: vi.fn(),
};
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

import { updateExpense } from "../update-expense";

const validPayload = {
  expenseId: "e1",
  groupId: "g1",
  description: "Lunch",
  amount: 1000,
  payers: [{ memberId: "m1", amount: 1000 }],
  splits: [{ memberId: "m1", amount: 1000 }],
};

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  groupRepoMock.findById.mockResolvedValue({ id: "g1", name: "Trip" });
  memberRepoMock.getActiveMembers.mockResolvedValue([]);
  notificationRepoMock.createMany.mockResolvedValue(undefined);
});

describe("updateExpense — auth", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValue(
      Object.assign(new Error("Not authenticated"), {
        code: "UNAUTHORIZED",
        userMessage: "Please sign in to continue.",
        name: "AppError",
      }),
    );
    updateExpenseUseCaseMock.mockReturnValue(Effect.succeed({ id: "e1" }));
    const res = await updateExpense({ data: validPayload });
    expect(res.error).not.toBeNull();
    expect(res.data).toBeNull();
  });
});

describe("updateExpense — validation", () => {
  it("rejects missing expenseId", async () => {
    const { expenseId: _omitted, ...withoutExpenseId } = validPayload;
    await expect(updateExpense({ data: { ...withoutExpenseId, expenseId: "" } })).rejects.toThrow(
      "Expense ID is required",
    );
  });

  it("rejects amount <= 0", async () => {
    await expect(
      updateExpense({
        data: { ...validPayload, amount: 0, payers: [{ memberId: "m1", amount: 0 }] },
      }),
    ).rejects.toThrow("Amount must be greater than 0");
  });

  it("rejects when payer amounts mismatch total", async () => {
    await expect(
      updateExpense({
        data: {
          ...validPayload,
          amount: 1000,
          payers: [{ memberId: "m1", amount: 500 }],
        },
      }),
    ).rejects.toThrow("Payer amounts must equal the total expense amount");
  });
});

describe("updateExpense — mutation", () => {
  it("calls updateExpense use case with correct data on success", async () => {
    const updatedExpense = { id: "e1", description: "Lunch", amount: 1000 };
    updateExpenseUseCaseMock.mockReturnValue(Effect.succeed(updatedExpense));

    const res = await updateExpense({ data: validPayload });

    expect(updateExpenseUseCaseMock).toHaveBeenCalledWith(
      expect.objectContaining({
        expenseId: "e1",
        groupId: "g1",
        description: "Lunch",
        amount: 1000,
      }),
      "u1",
    );
    expect(res.error).toBeNull();
    expect(res.data).toEqual(updatedExpense);
  });

  it("returns error when use case fails with NotMember", async () => {
    const { NotMember } = await import("@rakoi/application/errors");
    updateExpenseUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));

    const res = await updateExpense({ data: validPayload });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
    expect(res.error?.message).toMatch(/not a member/i);
  });

  it("returns error when use case fails with ExpenseNotFound", async () => {
    const { ExpenseNotFound } = await import("@rakoi/application/errors");
    updateExpenseUseCaseMock.mockReturnValue(Effect.fail(new ExpenseNotFound()));

    const res = await updateExpense({ data: validPayload });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("NOT_FOUND");
  });

  it("allows changing splitType across modes", async () => {
    const updatedExpense = { id: "e1", description: "Dinner", amount: 2000 };
    updateExpenseUseCaseMock.mockReturnValue(Effect.succeed(updatedExpense));

    const payloadWithSplitType = {
      expenseId: "e1",
      groupId: "g1",
      description: "Dinner",
      amount: 2000,
      splitType: "amounts",
      payers: [{ memberId: "m1", amount: 2000 }],
      splits: [{ memberId: "m1", amount: 2000 }],
    };

    const res = await updateExpense({ data: payloadWithSplitType });

    expect(updateExpenseUseCaseMock).toHaveBeenCalledWith(
      expect.objectContaining({ splitType: "amounts" }),
      "u1",
    );
    expect(res.error).toBeNull();
    expect(res.data).toEqual(updatedExpense);
  });
});
