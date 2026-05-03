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

const memberRepoMock = {
  verifyActiveMembership: vi.fn(),
};
const configRepoMock = {
  findByGroupId: vi.fn(),
};

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  RecurringConfigRepository: vi.fn(() => configRepoMock),
  GroupRepository: vi.fn(() => ({})),
  SettlementRepository: vi.fn(() => ({})),
  PaymentRepository: vi.fn(() => ({})),
  GroupInviteRepository: vi.fn(() => ({})),
  ExpenseRepository: vi.fn(() => ({})),
  BalanceRepository: vi.fn(() => ({})),
  NotificationRepository: vi.fn(() => ({})),
  BillingPeriodRepository: vi.fn(() => ({})),
}));

import { getRecurringConfigs } from "../get-recurring-configs";

const VALID = { data: { groupId: "g1" } };
const MEMBER_MEMBERSHIP = { id: "m1", role: "member" };
const MOCK_CONFIGS = [
  { id: "rc1", groupId: "g1", name: "Rent", isActive: true },
  { id: "rc2", groupId: "g1", name: "Internet", isActive: false },
];

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
  memberRepoMock.verifyActiveMembership.mockResolvedValue(MEMBER_MEMBERSHIP);
  configRepoMock.findByGroupId.mockResolvedValue(MOCK_CONFIGS);
});

describe("getRecurringConfigs", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValueOnce(new Error("no session"));
    const result = await getRecurringConfigs(VALID);
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });

  it("rejects missing groupId via validator", async () => {
    await expect(getRecurringConfigs({ data: { groupId: "" } })).rejects.toThrow();
  });

  it("returns FORBIDDEN when actor is not a member", async () => {
    memberRepoMock.verifyActiveMembership.mockResolvedValueOnce(null);
    const result = await getRecurringConfigs(VALID);
    expect(result.error?.code).toBe("FORBIDDEN");
    expect(result.data).toBeNull();
  });

  it("returns the list of configs on success", async () => {
    const result = await getRecurringConfigs(VALID);
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(2);
    expect(result.data![0]).toMatchObject({ id: "rc1" });
  });

  it("calls configRepo.findByGroupId with the correct groupId", async () => {
    await getRecurringConfigs(VALID);
    expect(configRepoMock.findByGroupId).toHaveBeenCalledWith("g1");
  });
});
