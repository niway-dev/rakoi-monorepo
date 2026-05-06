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

const requireAuthMock = vi.fn().mockResolvedValue({ user: { id: "u1", name: "Alice" } });
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: (...a: unknown[]) => requireAuthMock(...a),
}));

const getGroupDetailUseCaseMock = vi.fn();
vi.mock("@rakoi/application/groups", () => ({
  getGroupDetail: (...a: unknown[]) => getGroupDetailUseCaseMock(...a),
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

import { getGroup } from "../get-group";

const SUCCESS_DATA = {
  group: {
    id: "g1",
    name: "Trip",
    description: null,
    currencyCode: "PEN",
    inviteCode: "ABC",
    inviteMaxUses: null,
    inviteUseCount: 0,
    inviteExpiresAt: null,
    totalExpenses: 0,
    expenseCount: 0,
    memberCount: 1,
    userBalance: 0,
    type: "trip",
    category: "general",
    userPinnedAt: null,
  },
  members: [],
  currentMemberId: "m1",
};

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  getGroupDetailUseCaseMock.mockReturnValue(Effect.succeed(SUCCESS_DATA));
});

describe("getGroup", () => {
  it("returns data on success", async () => {
    const res = await getGroup({ data: { groupId: "g1" } });

    expect(res.error).toBeNull();
    expect(res.data?.group.id).toBe("g1");
  });

  it("returns FORBIDDEN when use case fails with NotMember", async () => {
    getGroupDetailUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));

    const res = await getGroup({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns NOT_FOUND when use case fails with GroupNotFound", async () => {
    getGroupDetailUseCaseMock.mockReturnValue(Effect.fail(new GroupNotFound()));

    const res = await getGroup({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("NOT_FOUND");
  });

  it("returns INTERNAL when use case fails with InternalError", async () => {
    getGroupDetailUseCaseMock.mockReturnValue(
      Effect.fail(new InternalError({ operation: "test" })),
    );

    const res = await getGroup({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("INTERNAL");
  });

  it("returns UNAUTHORIZED when not signed in", async () => {
    requireAuthMock.mockRejectedValue(Errors.unauthorized());

    const res = await getGroup({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("UNAUTHORIZED");
  });

  it("calls getGroupDetail use case with correct args", async () => {
    await getGroup({ data: { groupId: "g1" } });

    expect(getGroupDetailUseCaseMock).toHaveBeenCalledWith("g1", "u1");
  });
});
