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

const requireAuthMock = vi.fn().mockResolvedValue({ user: { id: "u1", name: "Alice" } });
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: (...a: unknown[]) => requireAuthMock(...a),
}));

const paymentRepoMock = {
  findById: vi.fn(),
  updateStatus: vi.fn().mockResolvedValue(undefined),
};
const settlementRepoMock = {
  findById: vi.fn(),
  updateStatus: vi.fn().mockResolvedValue(undefined),
  updateRemainingAmount: vi.fn().mockResolvedValue(undefined),
};
const memberRepoMock = {
  verifyActiveMembership: vi.fn(),
  getActiveMembers: vi.fn().mockResolvedValue([]),
};
const notificationRepoMock = { create: vi.fn().mockResolvedValue(undefined) };
const groupRepoMock = { findById: vi.fn().mockResolvedValue({ id: "g1", name: "Trip" }) };

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  SettlementRepository: vi.fn(() => settlementRepoMock),
  PaymentRepository: vi.fn(() => paymentRepoMock),
  NotificationRepository: vi.fn(() => notificationRepoMock),
  GroupRepository: vi.fn(() => groupRepoMock),
  GroupInviteRepository: vi.fn(() => ({})),
  ExpenseRepository: vi.fn(() => ({})),
  BalanceRepository: vi.fn(() => ({})),
  BillingPeriodRepository: vi.fn(() => ({})),
  RecurringConfigRepository: vi.fn(() => ({})),
}));

import { confirmPayment } from "../confirm-payment";

const BASE_PAYMENT = {
  id: "p1",
  status: "payment_submitted",
  settlementId: "s1",
  amount: 500,
  submittedBy: "m2",
};
const BASE_SETTLEMENT = {
  id: "s1",
  groupId: "g1",
  creditorId: "m1",
  debtorId: "m2",
  remainingAmount: 500,
  status: "pending",
};
const BASE_MEMBERSHIP = { id: "m1", role: "member", userId: "u1" };

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  paymentRepoMock.findById.mockResolvedValue({ ...BASE_PAYMENT });
  paymentRepoMock.updateStatus.mockResolvedValue(undefined);
  settlementRepoMock.findById.mockResolvedValue({ ...BASE_SETTLEMENT });
  settlementRepoMock.updateRemainingAmount.mockResolvedValue(undefined);
  memberRepoMock.verifyActiveMembership.mockResolvedValue({ ...BASE_MEMBERSHIP });
  memberRepoMock.getActiveMembers.mockResolvedValue([]);
  groupRepoMock.findById.mockResolvedValue({ id: "g1", name: "Trip" });
  notificationRepoMock.create.mockResolvedValue(undefined);
});

describe("confirmPayment", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValueOnce(new Error("no session"));
    const result = await confirmPayment({ data: { paymentId: "p1" } });
    expect(result.error).not.toBeNull();
    expect(result.data).toBeNull();
  });

  it("returns error when payment not found", async () => {
    paymentRepoMock.findById.mockResolvedValueOnce(null);
    const result = await confirmPayment({ data: { paymentId: "p1" } });
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("NOT_FOUND");
    expect(result.data).toBeNull();
  });

  it("returns error when payment is not in submitted status", async () => {
    paymentRepoMock.findById.mockResolvedValueOnce({ ...BASE_PAYMENT, status: "confirmed" });
    const result = await confirmPayment({ data: { paymentId: "p1" } });
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("VALIDATION");
    expect(result.data).toBeNull();
  });

  it("returns error when current user is not the creditor", async () => {
    // membership.id (m99) !== settlement.creditorId (m1)
    memberRepoMock.verifyActiveMembership.mockResolvedValueOnce({ ...BASE_MEMBERSHIP, id: "m99" });
    const result = await confirmPayment({ data: { paymentId: "p1" } });
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("FORBIDDEN");
    expect(result.data).toBeNull();
  });

  it("calls paymentRepo.updateStatus and returns success on happy path", async () => {
    const result = await confirmPayment({ data: { paymentId: "p1" } });
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ confirmed: true });
    expect(paymentRepoMock.updateStatus).toHaveBeenCalledWith(
      "p1",
      "confirmed",
      expect.objectContaining({ confirmedAt: expect.any(Date) }),
    );
  });
});
