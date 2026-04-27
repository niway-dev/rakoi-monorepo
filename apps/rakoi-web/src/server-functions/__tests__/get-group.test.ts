import { describe, it, expect, vi, beforeEach } from "vitest";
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
  ExpenseRepository: vi.fn(() => ({})),
  BalanceRepository: vi.fn(() => ({})),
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
  },
  members: [],
  currentMemberId: "m1",
};

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
});

describe("getGroup — error code mapping", () => {
  it("returns FORBIDDEN when use case reports NOT_MEMBER", async () => {
    getGroupDetailUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "NOT_MEMBER", message: "Not a member of this group" },
    });

    const res = await getGroup({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns NOT_FOUND when use case reports GROUP_NOT_FOUND", async () => {
    getGroupDetailUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "GROUP_NOT_FOUND", message: "Group not found" },
    });

    const res = await getGroup({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("NOT_FOUND");
  });

  it("returns INTERNAL when use case reports INTERNAL_ERROR", async () => {
    getGroupDetailUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "INTERNAL_ERROR", message: "Failed to load group details" },
    });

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

  it("returns data on success", async () => {
    getGroupDetailUseCaseMock.mockResolvedValue({ data: SUCCESS_DATA, error: null });

    const res = await getGroup({ data: { groupId: "g1" } });

    expect(res.error).toBeNull();
    expect(res.data?.group.id).toBe("g1");
  });
});
