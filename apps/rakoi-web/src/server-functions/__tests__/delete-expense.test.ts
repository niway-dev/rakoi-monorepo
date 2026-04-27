import { describe, it, expect, vi, beforeEach } from "vitest";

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

const memberRepoMock = {};
const expenseRepoMock = {};
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  ExpenseRepository: vi.fn(() => expenseRepoMock),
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
    deleteExpenseUseCaseMock.mockResolvedValue({ data: { id: "e1" }, error: null });
    const res = await deleteExpense({ data: { expenseId: "e1", groupId: "g1" } });
    expect(deleteExpenseUseCaseMock).toHaveBeenCalledWith(
      { memberRepo: memberRepoMock, expenseRepo: expenseRepoMock },
      { expenseId: "e1", groupId: "g1" },
      "u1",
    );
    expect(res.data).toEqual({ id: "e1" });
    expect(res.error).toBeNull();
  });

  it("returns error when use case returns NOT_MEMBER", async () => {
    deleteExpenseUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "NOT_MEMBER", message: "not a member" },
    });
    const res = await deleteExpense({ data: { expenseId: "e1", groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error).not.toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns error when use case returns EXPENSE_NOT_FOUND", async () => {
    deleteExpenseUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "EXPENSE_NOT_FOUND", message: "expense not found" },
    });
    const res = await deleteExpense({ data: { expenseId: "e1", groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error).not.toBeNull();
    expect(res.error?.code).toBe("NOT_FOUND");
  });
});
