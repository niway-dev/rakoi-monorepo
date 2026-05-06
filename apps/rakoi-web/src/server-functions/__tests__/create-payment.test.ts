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

const createPaymentUseCaseMock = vi.fn();
vi.mock("@rakoi/application/payments", () => ({
  createPayment: (...a: unknown[]) => createPaymentUseCaseMock(...a),
}));

const memberRepoMock = { getActiveMembers: vi.fn().mockResolvedValue([]) };
const settlementRepoMock = { findById: vi.fn().mockResolvedValue(null) };
const paymentRepoMock = {};
const notificationRepoMock = { create: vi.fn().mockResolvedValue(undefined) };
const groupRepoMock = { findById: vi.fn().mockResolvedValue({ id: "g1", name: "Trip" }) };

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupRepository: vi.fn(() => groupRepoMock),
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  GroupInviteRepository: vi.fn(() => ({})),
  PaymentRepository: vi.fn(() => paymentRepoMock),
  SettlementRepository: vi.fn(() => settlementRepoMock),
  NotificationRepository: vi.fn(() => notificationRepoMock),
  ExpenseRepository: vi.fn(() => ({})),
  BalanceRepository: vi.fn(() => ({})),
  BillingPeriodRepository: vi.fn(() => ({})),
  RecurringConfigRepository: vi.fn(() => ({})),
}));

import { createPayment } from "../create-payment";
import {
  SettlementNotFound,
  NotMember,
  SettlementOverpaid,
  AlreadySettled,
} from "@rakoi/application/errors";
import { NotParty } from "@rakoi/application/errors";

const validPayload = { data: { settlementId: "s1", amount: 500, method: "cash" } };

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  memberRepoMock.getActiveMembers.mockResolvedValue([]);
  settlementRepoMock.findById.mockResolvedValue(null);
  groupRepoMock.findById.mockResolvedValue({ id: "g1", name: "Trip" });
  notificationRepoMock.create.mockResolvedValue(undefined);
  // Default: use case succeeds
  createPaymentUseCaseMock.mockReturnValue(
    Effect.succeed({ id: "p1", status: "payment_submitted" }),
  );
});

describe("createPayment", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValueOnce(new Error("no session"));
    const result = await createPayment(validPayload);
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });

  it("rejects amount <= 0 via validator", async () => {
    await expect(
      createPayment({ data: { settlementId: "s1", amount: 0, method: "cash" } }),
    ).rejects.toThrow(/greater than 0/i);
  });

  it("rejects missing method via validator", async () => {
    await expect(
      createPayment({ data: { settlementId: "s1", amount: 500, method: "" } }),
    ).rejects.toThrow(/payment method is required/i);
  });

  it("calls use case and returns data on success", async () => {
    createPaymentUseCaseMock.mockReturnValue(
      Effect.succeed({ id: "p1", status: "payment_submitted" }),
    );
    const result = await createPayment(validPayload);
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ id: "p1" });
    expect(createPaymentUseCaseMock).toHaveBeenCalledWith(
      { settlementId: "s1", amount: 500, method: "cash", note: undefined },
      "u1",
    );
  });

  it("returns FORBIDDEN error when use case fails with NotMember", async () => {
    createPaymentUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));
    const result = await createPayment(validPayload);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("returns NOT_FOUND error when use case fails with SettlementNotFound", async () => {
    createPaymentUseCaseMock.mockReturnValue(Effect.fail(new SettlementNotFound()));
    const result = await createPayment(validPayload);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("NOT_FOUND");
  });

  it("returns VALIDATION error when use case fails with SettlementOverpaid", async () => {
    createPaymentUseCaseMock.mockReturnValue(
      Effect.fail(new SettlementOverpaid({ pendingSum: 500 })),
    );
    const result = await createPayment(validPayload);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("VALIDATION");
  });

  it("returns CONFLICT error when use case fails with AlreadySettled", async () => {
    createPaymentUseCaseMock.mockReturnValue(Effect.fail(new AlreadySettled()));
    const result = await createPayment(validPayload);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("CONFLICT");
  });

  it("returns FORBIDDEN error when use case fails with NotParty", async () => {
    createPaymentUseCaseMock.mockReturnValue(Effect.fail(new NotParty()));
    const result = await createPayment(validPayload);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("FORBIDDEN");
  });
});
