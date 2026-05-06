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
  getActiveMembers: vi.fn(),
};
const groupRepoMock = {
  findById: vi.fn(),
  update: vi.fn().mockResolvedValue(undefined),
};
const configRepoMock = {
  create: vi.fn(),
  findById: vi.fn(),
  update: vi.fn().mockResolvedValue(undefined),
  setActive: vi.fn().mockResolvedValue(undefined),
};

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  GroupRepository: vi.fn(() => groupRepoMock),
  RecurringConfigRepository: vi.fn(() => configRepoMock),
  SettlementRepository: vi.fn(() => ({})),
  PaymentRepository: vi.fn(() => ({})),
  GroupInviteRepository: vi.fn(() => ({})),
  ExpenseRepository: vi.fn(() => ({})),
  BalanceRepository: vi.fn(() => ({})),
  NotificationRepository: vi.fn(() => ({})),
  BillingPeriodRepository: vi.fn(() => ({})),
}));

import { createRecurringConfig } from "../create-recurring-config";
import { updateRecurringConfig } from "../update-recurring-config";
import { toggleRecurringConfig } from "../toggle-recurring-config";

const ADMIN_MEMBERSHIP = { id: "m1", role: "admin" };
const MEMBER_MEMBERSHIP = { id: "m1", role: "member" };
const ACTIVE_MEMBERS = [{ memberId: "payer1", displayName: "Payer" }];
const VALID_CREATE = {
  data: {
    groupId: "g1",
    name: "Rent",
    amount: 10000,
    frequency: "monthly",
    billingDay: 1,
    splitMode: "even",
    payerId: "payer1",
    startDate: "2025-01-01",
  },
};
const CREATED_CONFIG = {
  id: "rc1",
  groupId: "g1",
  name: "Rent",
  amount: 10000,
  isActive: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
  memberRepoMock.verifyActiveMembership.mockResolvedValue(ADMIN_MEMBERSHIP);
  memberRepoMock.getActiveMembers.mockResolvedValue(ACTIVE_MEMBERS);
  groupRepoMock.findById.mockResolvedValue({ id: "g1", type: "standard" });
  groupRepoMock.update.mockResolvedValue(undefined);
  configRepoMock.create.mockResolvedValue(CREATED_CONFIG);
  configRepoMock.update.mockResolvedValue(undefined);
  configRepoMock.setActive.mockResolvedValue(undefined);
});

// ─── createRecurringConfig ───────────────────────────────────────────────────

describe("createRecurringConfig", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValueOnce(new Error("no session"));
    const result = await createRecurringConfig(VALID_CREATE);
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });

  it("rejects missing groupId via validator", async () => {
    await expect(
      createRecurringConfig({
        data: { ...VALID_CREATE.data, groupId: "" },
      }),
    ).rejects.toThrow();
  });

  it("rejects amount <= 0 via validator", async () => {
    await expect(
      createRecurringConfig({
        data: { ...VALID_CREATE.data, amount: 0 },
      }),
    ).rejects.toThrow();
  });

  it("rejects billingDay > 28 via validator", async () => {
    await expect(
      createRecurringConfig({
        data: { ...VALID_CREATE.data, billingDay: 29 },
      }),
    ).rejects.toThrow();
  });

  it("returns FORBIDDEN when actor is not a member", async () => {
    memberRepoMock.verifyActiveMembership.mockResolvedValueOnce(null);
    const result = await createRecurringConfig(VALID_CREATE);
    expect(result.error?.code).toBe("FORBIDDEN");
    expect(result.data).toBeNull();
  });

  it("returns FORBIDDEN when actor is not an admin", async () => {
    memberRepoMock.verifyActiveMembership.mockResolvedValueOnce(MEMBER_MEMBERSHIP);
    const result = await createRecurringConfig(VALID_CREATE);
    expect(result.error?.code).toBe("FORBIDDEN");
    expect(result.data).toBeNull();
  });

  it("returns VALIDATION error when payer is not an active member", async () => {
    memberRepoMock.getActiveMembers.mockResolvedValueOnce([
      { memberId: "other", displayName: "Other" },
    ]);
    const result = await createRecurringConfig(VALID_CREATE);
    expect(result.error?.code).toBe("VALIDATION");
    expect(result.data).toBeNull();
  });

  it("creates config and returns it on success", async () => {
    const result = await createRecurringConfig(VALID_CREATE);
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ id: "rc1", groupId: "g1" });
    expect(configRepoMock.create).toHaveBeenCalled();
  });
});

// ─── updateRecurringConfig ───────────────────────────────────────────────────

describe("updateRecurringConfig", () => {
  const VALID_UPDATE = {
    data: { configId: "rc1", groupId: "g1", updates: { name: "New Name" } },
  };

  beforeEach(() => {
    configRepoMock.findById.mockResolvedValue({ id: "rc1", groupId: "g1" });
  });

  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValueOnce(new Error("no session"));
    const result = await updateRecurringConfig(VALID_UPDATE);
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });

  it("rejects missing configId via validator", async () => {
    await expect(
      updateRecurringConfig({
        data: { configId: "", groupId: "g1", updates: {} },
      }),
    ).rejects.toThrow();
  });

  it("returns FORBIDDEN when actor is not a member", async () => {
    memberRepoMock.verifyActiveMembership.mockResolvedValueOnce(null);
    const result = await updateRecurringConfig(VALID_UPDATE);
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("returns FORBIDDEN when actor is not an admin", async () => {
    memberRepoMock.verifyActiveMembership.mockResolvedValueOnce(MEMBER_MEMBERSHIP);
    const result = await updateRecurringConfig(VALID_UPDATE);
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("returns NOT_FOUND when config does not exist", async () => {
    configRepoMock.findById.mockResolvedValueOnce(null);
    const result = await updateRecurringConfig(VALID_UPDATE);
    expect(result.error?.code).toBe("NOT_FOUND");
  });

  it("returns NOT_FOUND when config belongs to a different group", async () => {
    configRepoMock.findById.mockResolvedValueOnce({ id: "rc1", groupId: "g99" });
    const result = await updateRecurringConfig(VALID_UPDATE);
    expect(result.error?.code).toBe("NOT_FOUND");
  });

  it("calls configRepo.update and returns { updated: true } on success", async () => {
    const result = await updateRecurringConfig(VALID_UPDATE);
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ updated: true });
    expect(configRepoMock.update).toHaveBeenCalledWith("rc1", { name: "New Name" });
  });
});

// ─── toggleRecurringConfig ───────────────────────────────────────────────────

describe("toggleRecurringConfig", () => {
  const VALID_TOGGLE = { data: { configId: "rc1", groupId: "g1", active: false } };

  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValueOnce(new Error("no session"));
    const result = await toggleRecurringConfig(VALID_TOGGLE);
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });

  it("rejects missing configId via validator", async () => {
    await expect(
      toggleRecurringConfig({
        data: { configId: "", groupId: "g1", active: false },
      }),
    ).rejects.toThrow();
  });

  it("returns FORBIDDEN when actor is not a member", async () => {
    memberRepoMock.verifyActiveMembership.mockResolvedValueOnce(null);
    const result = await toggleRecurringConfig(VALID_TOGGLE);
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("returns FORBIDDEN when actor is not an admin", async () => {
    memberRepoMock.verifyActiveMembership.mockResolvedValueOnce(MEMBER_MEMBERSHIP);
    const result = await toggleRecurringConfig(VALID_TOGGLE);
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("calls configRepo.setActive and returns { active: false } on success", async () => {
    const result = await toggleRecurringConfig(VALID_TOGGLE);
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ active: false });
    expect(configRepoMock.setActive).toHaveBeenCalledWith("rc1", false);
  });
});
