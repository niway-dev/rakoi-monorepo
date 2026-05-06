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

const requireAuthMock = vi.fn().mockResolvedValue({ user: { id: "u1" } });
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: (...a: unknown[]) => requireAuthMock(...a),
}));

const deleteExpenseUseCaseMock = vi.fn();
vi.mock("@rakoi/application/expenses", () => ({
  deleteExpense: (...a: unknown[]) => deleteExpenseUseCaseMock(...a),
}));

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupRepository: vi.fn(() => ({})),
  GroupMemberRepository: vi.fn(() => ({})),
  ExpenseRepository: vi.fn(() => ({})),
  NotificationRepository: vi.fn(() => ({})),
  GroupInviteRepository: vi.fn(() => ({})),
  PaymentRepository: vi.fn(() => ({})),
  SettlementRepository: vi.fn(() => ({})),
  BalanceRepository: vi.fn(() => ({})),
  BillingPeriodRepository: vi.fn(() => ({})),
  RecurringConfigRepository: vi.fn(() => ({})),
}));

import { deleteExpense } from "../delete-expense";

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
});

describe("deleteExpense", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValue(
      Object.assign(new Error("Not authenticated"), { code: "UNAUTHORIZED" }),
    );
    const res = await deleteExpense({ data: { expenseId: "e1", groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error).not.toBeNull();
  });

  it("rejects missing expenseId via validator", async () => {
    await expect(deleteExpense({ data: { groupId: "g1" } } as never)).rejects.toThrow();
  });

  it("calls deleteExpense use case and returns data on success", async () => {
    deleteExpenseUseCaseMock.mockReturnValue(Effect.succeed({ deleted: true }));
    const res = await deleteExpense({ data: { expenseId: "e1", groupId: "g1" } });
    expect(deleteExpenseUseCaseMock).toHaveBeenCalledWith("e1", "g1", "u1");
    expect(res.data).toEqual({ deleted: true });
    expect(res.error).toBeNull();
  });

  it("returns error when use case fails with NOT_MEMBER", async () => {
    const { NotMember } = await import("@rakoi/application/errors");
    deleteExpenseUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));
    const res = await deleteExpense({ data: { expenseId: "e1", groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error).not.toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns error when use case fails with EXPENSE_NOT_FOUND", async () => {
    const { ExpenseNotFound } = await import("@rakoi/application/errors");
    deleteExpenseUseCaseMock.mockReturnValue(Effect.fail(new ExpenseNotFound()));
    const res = await deleteExpense({ data: { expenseId: "e1", groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error).not.toBeNull();
    expect(res.error?.code).toBe("NOT_FOUND");
  });
});
