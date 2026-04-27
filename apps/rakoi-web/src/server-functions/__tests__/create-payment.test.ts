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
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  SettlementRepository: vi.fn(() => settlementRepoMock),
  PaymentRepository: vi.fn(() => paymentRepoMock),
  NotificationRepository: vi.fn(() => notificationRepoMock),
  GroupRepository: vi.fn(() => groupRepoMock),
}));

import { createPayment } from "../create-payment";

const validPayload = { data: { settlementId: "s1", amount: 500, method: "cash" } };

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  memberRepoMock.getActiveMembers.mockResolvedValue([]);
  settlementRepoMock.findById.mockResolvedValue(null);
  groupRepoMock.findById.mockResolvedValue({ id: "g1", name: "Trip" });
  notificationRepoMock.create.mockResolvedValue(undefined);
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

  it("calls use case with correct args on success", async () => {
    createPaymentUseCaseMock.mockResolvedValue({ data: { id: "p1" }, error: null });
    const result = await createPayment(validPayload);
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ id: "p1" });
    expect(createPaymentUseCaseMock).toHaveBeenCalledWith(
      expect.objectContaining({
        memberRepo: memberRepoMock,
        settlementRepo: settlementRepoMock,
        paymentRepo: paymentRepoMock,
      }),
      { settlementId: "s1", amount: 500, method: "cash", note: undefined },
      "u1",
    );
  });

  it("returns error when use case returns NOT_MEMBER", async () => {
    createPaymentUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "NOT_MEMBER", message: "User is not a member" },
    });
    const result = await createPayment(validPayload);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("returns error when use case returns SETTLEMENT_NOT_FOUND", async () => {
    createPaymentUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "SETTLEMENT_NOT_FOUND", message: "Settlement not found" },
    });
    const result = await createPayment(validPayload);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("NOT_FOUND");
  });

  it("returns error when use case returns AMOUNT_EXCEEDS_REMAINING", async () => {
    createPaymentUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "AMOUNT_EXCEEDS_REMAINING", message: "Amount exceeds remaining balance" },
    });
    const result = await createPayment(validPayload);
    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("VALIDATION");
  });
});
