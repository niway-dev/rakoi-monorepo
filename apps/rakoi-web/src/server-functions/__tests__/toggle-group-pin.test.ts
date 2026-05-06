import { describe, it, expect, vi, beforeEach } from "vitest";
import { Effect } from "effect";
import { NotMember, InternalError } from "@rakoi/application/errors";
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

const toggleGroupPinUseCaseMock = vi.fn();
vi.mock("@rakoi/application/groups", () => ({
  toggleGroupPin: (...a: unknown[]) => toggleGroupPinUseCaseMock(...a),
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

import { toggleGroupPin } from "../toggle-group-pin";

const PINNED_AT = new Date("2026-01-01T00:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  toggleGroupPinUseCaseMock.mockReturnValue(Effect.succeed({ pinnedAt: PINNED_AT }));
});

describe("toggleGroupPin", () => {
  it("returns { pinnedAt } on success when pinning", async () => {
    const res = await toggleGroupPin({ data: { groupId: "g1" } });

    expect(res.error).toBeNull();
    expect(res.data).toEqual({ pinnedAt: PINNED_AT });
  });

  it("returns { pinnedAt: null } on success when unpinning", async () => {
    toggleGroupPinUseCaseMock.mockReturnValue(Effect.succeed({ pinnedAt: null }));

    const res = await toggleGroupPin({ data: { groupId: "g1" } });

    expect(res.error).toBeNull();
    expect(res.data).toEqual({ pinnedAt: null });
  });

  it("calls toggleGroupPin use case with correct args", async () => {
    await toggleGroupPin({ data: { groupId: "g1" } });

    expect(toggleGroupPinUseCaseMock).toHaveBeenCalledWith("g1", "u1");
  });

  it("returns FORBIDDEN when use case fails with NotMember", async () => {
    toggleGroupPinUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));

    const res = await toggleGroupPin({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns INTERNAL when use case fails with InternalError", async () => {
    toggleGroupPinUseCaseMock.mockReturnValue(
      Effect.fail(new InternalError({ operation: "test" })),
    );

    const res = await toggleGroupPin({ data: { groupId: "g1" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("INTERNAL");
  });

  it("rejects missing groupId via validator", async () => {
    await expect(toggleGroupPin({ data: { groupId: "" } })).rejects.toThrow();
  });

  it("returns UNAUTHORIZED when not signed in", async () => {
    requireAuthMock.mockRejectedValue(Errors.unauthorized());

    const res = await toggleGroupPin({ data: { groupId: "g1" } });

    expect(res.error?.code).toBe("UNAUTHORIZED");
  });
});
