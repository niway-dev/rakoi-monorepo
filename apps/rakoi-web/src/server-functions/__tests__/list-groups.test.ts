import { describe, it, expect, vi, beforeEach } from "vitest";
import { Effect } from "effect";
import { InternalError } from "@rakoi/application/errors";
import { Errors } from "@/lib/server/errors";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      handler(fn: () => Promise<unknown>) {
        return async () => fn();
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

const listGroupsUseCaseMock = vi.fn();
vi.mock("@rakoi/application/groups", () => ({
  listGroups: (...a: unknown[]) => listGroupsUseCaseMock(...a),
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

import { listGroups } from "../list-groups";

const SUMMARIES = [
  {
    id: "g1",
    name: "Trip",
    description: null,
    currencyCode: "PEN",
    category: "general",
    memberCount: 2,
    totalExpenses: 1000,
    expenseCount: 1,
    userBalance: 0,
    pinnedAt: null,
    importantAt: null,
    archivedAt: null,
    memberPreviews: [],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  listGroupsUseCaseMock.mockReturnValue(Effect.succeed(SUMMARIES));
});

describe("listGroups", () => {
  it("returns summaries on success", async () => {
    const res = await listGroups();

    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1);
    expect(res.data![0]!.id).toBe("g1");
  });

  it("returns empty array when user has no groups", async () => {
    listGroupsUseCaseMock.mockReturnValue(Effect.succeed([]));

    const res = await listGroups();

    expect(res.error).toBeNull();
    expect(res.data).toEqual([]);
  });

  it("returns INTERNAL when use case fails", async () => {
    listGroupsUseCaseMock.mockReturnValue(
      Effect.fail(new InternalError({ operation: "listGroups" })),
    );

    const res = await listGroups();

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("INTERNAL");
  });

  it("returns UNAUTHORIZED when not signed in", async () => {
    requireAuthMock.mockRejectedValue(Errors.unauthorized());

    const res = await listGroups();

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("UNAUTHORIZED");
  });

  it("calls listGroups use case with the current user id", async () => {
    await listGroups();

    expect(listGroupsUseCaseMock).toHaveBeenCalledWith("u1");
  });
});
