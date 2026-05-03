import { describe, it, expect, vi, beforeEach } from "vitest";
import { Effect } from "effect";
import { NotMember, InternalError } from "@rakoi/application/errors";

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

const addOfflineMemberUseCaseMock = vi.fn();
vi.mock("@rakoi/application/groups", () => ({
  addOfflineMember: (...a: unknown[]) => addOfflineMemberUseCaseMock(...a),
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

import { addOfflineMember } from "../add-offline-member";

const MEMBER = { id: "mem-2", groupId: "g1", displayName: "Pedro", isOffline: true };

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  addOfflineMemberUseCaseMock.mockReturnValue(Effect.succeed(MEMBER));
});

describe("addOfflineMember", () => {
  it("returns member data on success", async () => {
    const res = await addOfflineMember({ data: { groupId: "g1", displayName: "Pedro" } });

    expect(res.error).toBeNull();
    expect(res.data).toEqual(MEMBER);
  });

  it("calls addOfflineMember use case with correct args", async () => {
    await addOfflineMember({ data: { groupId: "g1", displayName: "  Pedro  " } });

    expect(addOfflineMemberUseCaseMock).toHaveBeenCalledWith("g1", "Pedro", "u1");
  });

  it("trims displayName before passing to use case", async () => {
    await addOfflineMember({ data: { groupId: "g1", displayName: "  Maria  " } });

    expect(addOfflineMemberUseCaseMock).toHaveBeenCalledWith("g1", "Maria", "u1");
  });

  it("returns FORBIDDEN when use case fails with NotMember", async () => {
    addOfflineMemberUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));

    const res = await addOfflineMember({ data: { groupId: "g1", displayName: "Pedro" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns INTERNAL when use case fails with InternalError", async () => {
    addOfflineMemberUseCaseMock.mockReturnValue(
      Effect.fail(new InternalError({ operation: "test" })),
    );

    const res = await addOfflineMember({ data: { groupId: "g1", displayName: "Pedro" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("INTERNAL");
  });

  it("rejects empty displayName via validator", async () => {
    await expect(
      addOfflineMember({ data: { groupId: "g1", displayName: "   " } }),
    ).rejects.toThrow();
  });

  it("rejects displayName over 80 chars via validator", async () => {
    await expect(
      addOfflineMember({ data: { groupId: "g1", displayName: "x".repeat(81) } }),
    ).rejects.toThrow();
  });

  it("rejects missing groupId via validator", async () => {
    await expect(
      addOfflineMember({ data: { groupId: "", displayName: "Pedro" } }),
    ).rejects.toThrow();
  });

  it("returns UNAUTHORIZED when not signed in", async () => {
    const { Errors } = await import("@/lib/server/errors");
    requireAuthMock.mockRejectedValue(Errors.unauthorized());

    const res = await addOfflineMember({ data: { groupId: "g1", displayName: "Pedro" } });

    expect(res.error?.code).toBe("UNAUTHORIZED");
  });
});
