import { describe, it, expect, vi, beforeEach } from "vitest";
import { Effect } from "effect";
import { NotMember, GroupNotFound, InternalError } from "@rakoi/application/errors";
import { Errors } from "@/lib/server/errors";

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

const getGroupBalancesUseCaseMock = vi.fn();
vi.mock("@rakoi/application/groups", () => ({
  getGroupBalances: (...a: unknown[]) => getGroupBalancesUseCaseMock(...a),
}));

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupRepository: vi.fn(() => ({})),
  GroupMemberRepository: vi.fn(() => ({})),
  GroupInviteRepository: vi.fn(() => ({})),
  PaymentRepository: vi.fn(() => ({})),
  SettlementRepository: vi.fn(() => ({})),
  NotificationRepository: vi.fn(() => ({})),
  ExpenseRepository: vi.fn(() => ({})),
  BalanceRepository: vi.fn(() => ({})),
  BillingPeriodRepository: vi.fn(() => ({})),
  RecurringConfigRepository: vi.fn(() => ({})),
}));

import { getGroupBalances } from "../get-group-balances";

const SUCCESS_DATA = {
  currentMemberId: "m1",
  currencyCode: "PEN",
  totalExpenses: 1000,
  expenses: [],
  memberBreakdown: [],
  simplifiedDebts: [],
  settlements: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
  getGroupBalancesUseCaseMock.mockReturnValue(Effect.succeed(SUCCESS_DATA));
});

describe("getGroupBalances", () => {
  it("returns data on success", async () => {
    const res = await getGroupBalances({ data: { groupId: "g1" } });

    expect(res.error).toBeNull();
    expect(res.data?.currentMemberId).toBe("m1");
    expect(res.data?.currencyCode).toBe("PEN");
  });

  it("returns FORBIDDEN when use case fails with NotMember", async () => {
    getGroupBalancesUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));

    const res = await getGroupBalances({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns NOT_FOUND when use case fails with GroupNotFound", async () => {
    getGroupBalancesUseCaseMock.mockReturnValue(Effect.fail(new GroupNotFound()));

    const res = await getGroupBalances({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("NOT_FOUND");
  });

  it("returns INTERNAL when use case fails with InternalError", async () => {
    getGroupBalancesUseCaseMock.mockReturnValue(
      Effect.fail(new InternalError({ operation: "test" })),
    );

    const res = await getGroupBalances({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("INTERNAL");
  });

  it("returns UNAUTHORIZED when not signed in", async () => {
    requireAuthMock.mockRejectedValue(Errors.unauthorized());

    const res = await getGroupBalances({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("UNAUTHORIZED");
  });

  it("calls getGroupBalances use case with correct args", async () => {
    await getGroupBalances({ data: { groupId: "g1" } });

    expect(getGroupBalancesUseCaseMock).toHaveBeenCalledWith("g1", "u1");
  });
});
