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

const createSettlementUseCaseMock = vi.fn();
vi.mock("@rakoi/application/settlements", () => ({
  createSettlement: (...a: unknown[]) => createSettlementUseCaseMock(...a),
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

import { createSettlement } from "../create-settlement";
import { SelfSettlement, NotMember, NotParty } from "@rakoi/application/errors";

const VALID = { data: { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 500 } };

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
  // Default: use case succeeds
  createSettlementUseCaseMock.mockReturnValue(
    Effect.succeed({ id: "s1", groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 500 }),
  );
});

describe("createSettlement", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValueOnce(new Error("no session"));
    const result = await createSettlement(VALID);
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });

  it("rejects debtorId === creditorId via validator", async () => {
    await expect(
      createSettlement({ data: { groupId: "g1", debtorId: "m1", creditorId: "m1", amount: 500 } }),
    ).rejects.toThrow(/cannot settle with yourself/i);
  });

  it("rejects amount <= 0 via validator", async () => {
    await expect(
      createSettlement({ data: { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 0 } }),
    ).rejects.toThrow(/greater than 0/i);
  });

  it("calls use case with correct data and returns success", async () => {
    const settlement = { id: "s1", groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 500 };
    createSettlementUseCaseMock.mockReturnValue(Effect.succeed(settlement));

    const result = await createSettlement(VALID);

    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ id: "s1" });
    expect(createSettlementUseCaseMock).toHaveBeenCalledWith(
      { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 500 },
      "u1",
    );
  });

  it("returns FORBIDDEN error when use case fails with NotMember", async () => {
    createSettlementUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));
    const result = await createSettlement(VALID);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("returns FORBIDDEN error when use case fails with NotParty", async () => {
    createSettlementUseCaseMock.mockReturnValue(Effect.fail(new NotParty()));
    const result = await createSettlement(VALID);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("returns VALIDATION error when use case fails with SelfSettlement", async () => {
    createSettlementUseCaseMock.mockReturnValue(Effect.fail(new SelfSettlement()));
    const result = await createSettlement(VALID);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("VALIDATION");
  });
});
