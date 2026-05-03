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
const settlementRepoMock = { findById: vi.fn() };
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

import { disputePayment } from "../dispute-payment";

const BASE_PAYMENT = {
  id: "p1",
  settlementId: "s1",
  status: "payment_submitted",
  amount: 1000,
};

const BASE_SETTLEMENT = {
  id: "s1",
  groupId: "g1",
  creditorId: "m1",
  debtorId: "m2",
};

const BASE_MEMBERSHIP = {
  id: "m1",
  memberId: "m1",
  userId: "u1",
  isOffline: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  paymentRepoMock.updateStatus.mockResolvedValue(undefined);
  notificationRepoMock.create.mockResolvedValue(undefined);
  groupRepoMock.findById.mockResolvedValue({ id: "g1", name: "Trip" });
  memberRepoMock.getActiveMembers.mockResolvedValue([]);
});

describe("disputePayment", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValue(new Error("Please sign in to continue."));
    const res = await disputePayment({ data: { paymentId: "p1" } });
    expect(res.error).not.toBeNull();
  });

  it("returns error when payment not found", async () => {
    paymentRepoMock.findById.mockResolvedValue(null);
    const res = await disputePayment({ data: { paymentId: "p1" } });
    expect(res.error?.code).toBe("NOT_FOUND");
    expect(paymentRepoMock.updateStatus).not.toHaveBeenCalled();
  });

  it("returns error when payment is not in submitted status", async () => {
    paymentRepoMock.findById.mockResolvedValue({ ...BASE_PAYMENT, status: "confirmed" });
    const res = await disputePayment({ data: { paymentId: "p1" } });
    expect(res.error?.code).toBe("VALIDATION");
    expect(paymentRepoMock.updateStatus).not.toHaveBeenCalled();
  });

  it("returns error when current user is not the creditor", async () => {
    paymentRepoMock.findById.mockResolvedValue(BASE_PAYMENT);
    settlementRepoMock.findById.mockResolvedValue(BASE_SETTLEMENT);
    // membership.id !== settlement.creditorId → different member id
    memberRepoMock.verifyActiveMembership.mockResolvedValue({ ...BASE_MEMBERSHIP, id: "m99" });
    const res = await disputePayment({ data: { paymentId: "p1" } });
    expect(res.error?.code).toBe("FORBIDDEN");
    expect(paymentRepoMock.updateStatus).not.toHaveBeenCalled();
  });

  it("calls paymentRepo.updateStatus with DISPUTED status and stores reason", async () => {
    paymentRepoMock.findById.mockResolvedValue(BASE_PAYMENT);
    settlementRepoMock.findById.mockResolvedValue(BASE_SETTLEMENT);
    memberRepoMock.verifyActiveMembership.mockResolvedValue(BASE_MEMBERSHIP);

    const res = await disputePayment({ data: { paymentId: "p1", reason: "Wrong amount" } });

    expect(res.error).toBeNull();
    expect(res.data).toMatchObject({ disputed: true });
    expect(paymentRepoMock.updateStatus).toHaveBeenCalledWith(
      "p1",
      "disputed",
      expect.objectContaining({ disputeReason: "Wrong amount" }),
    );
  });
});
