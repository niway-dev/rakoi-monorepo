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

const deleteGroupUseCaseMock = vi.fn();
vi.mock("@rakoi/application/groups", () => ({
  deleteGroup: (...a: unknown[]) => deleteGroupUseCaseMock(...a),
}));

import { deleteGroup } from "../delete-group";

const DELETED_RESULT = { deleted: true } as const;

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
});

describe("deleteGroup", () => {
  it("returns error when not authenticated", async () => {
    requireAuthMock.mockRejectedValue(
      Object.assign(new Error("Not authenticated"), { code: "UNAUTHORIZED" }),
    );
    const res = await deleteGroup({ data: { groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error).not.toBeNull();
  });

  it("rejects missing groupId via Zod validator", async () => {
    await expect(deleteGroup({ data: {} } as never)).rejects.toThrow();
  });

  it("returns success when use case succeeds", async () => {
    deleteGroupUseCaseMock.mockReturnValue(Effect.succeed(DELETED_RESULT));
    const res = await deleteGroup({ data: { groupId: "g1" } });
    expect(res.data).toEqual(DELETED_RESULT);
    expect(res.error).toBeNull();
    expect(deleteGroupUseCaseMock).toHaveBeenCalledWith("g1", "u1");
  });

  it("returns FORBIDDEN error when use case fails with NotMember", async () => {
    const { NotMember } = await import("@rakoi/application/errors");
    deleteGroupUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));
    const res = await deleteGroup({ data: { groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns FORBIDDEN error when use case fails with NotAdmin", async () => {
    const { NotAdmin } = await import("@rakoi/application/errors");
    deleteGroupUseCaseMock.mockReturnValue(Effect.fail(new NotAdmin()));
    const res = await deleteGroup({ data: { groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns INTERNAL error when use case fails with InternalError", async () => {
    const { InternalError } = await import("@rakoi/application/errors");
    deleteGroupUseCaseMock.mockReturnValue(
      Effect.fail(new InternalError({ operation: "deleteGroup" })),
    );
    const res = await deleteGroup({ data: { groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("INTERNAL");
  });
});
