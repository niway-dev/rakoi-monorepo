import { describe, it, expect, vi, beforeEach } from "vitest";
import { Effect } from "effect";
import { NotMember, MemberNotFound, NotAdmin, InternalError } from "@rakoi/application/errors";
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

const removeGroupMemberUseCaseMock = vi.fn();
vi.mock("@rakoi/application/groups", () => ({
  removeGroupMember: (...a: unknown[]) => removeGroupMemberUseCaseMock(...a),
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

import { removeGroupMember } from "../remove-group-member";

const SUCCESS = { memberId: "mem-2" };

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  removeGroupMemberUseCaseMock.mockReturnValue(Effect.succeed(SUCCESS));
});

describe("removeGroupMember", () => {
  it("returns { memberId } on success", async () => {
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "mem-2" } });

    expect(res.error).toBeNull();
    expect(res.data).toEqual(SUCCESS);
  });

  it("calls removeGroupMember use case with correct args", async () => {
    await removeGroupMember({ data: { groupId: "g1", memberId: "mem-2" } });

    expect(removeGroupMemberUseCaseMock).toHaveBeenCalledWith("g1", "mem-2", "u1");
  });

  it("returns FORBIDDEN when use case fails with NotMember", async () => {
    removeGroupMemberUseCaseMock.mockReturnValue(Effect.fail(new NotMember()));

    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "mem-2" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns NOT_FOUND when use case fails with MemberNotFound", async () => {
    removeGroupMemberUseCaseMock.mockReturnValue(Effect.fail(new MemberNotFound()));

    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "mem-2" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("NOT_FOUND");
  });

  it("returns FORBIDDEN when use case fails with NotAdmin", async () => {
    removeGroupMemberUseCaseMock.mockReturnValue(Effect.fail(new NotAdmin()));

    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "mem-2" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns INTERNAL when use case fails with InternalError", async () => {
    removeGroupMemberUseCaseMock.mockReturnValue(
      Effect.fail(new InternalError({ operation: "test" })),
    );

    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "mem-2" } });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("INTERNAL");
  });

  it("rejects missing groupId via validator", async () => {
    await expect(removeGroupMember({ data: { groupId: "", memberId: "mem-2" } })).rejects.toThrow();
  });

  it("rejects missing memberId via validator", async () => {
    await expect(removeGroupMember({ data: { groupId: "g1", memberId: "" } })).rejects.toThrow();
  });

  it("returns UNAUTHORIZED when not signed in", async () => {
    requireAuthMock.mockRejectedValue(Errors.unauthorized());

    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "mem-2" } });

    expect(res.error?.code).toBe("UNAUTHORIZED");
  });
});
