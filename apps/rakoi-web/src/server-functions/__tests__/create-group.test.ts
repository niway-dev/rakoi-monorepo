import { describe, it, expect, vi, beforeEach } from "vitest";
import { Effect } from "effect";
import { InternalError } from "@rakoi/application/errors";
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

const createGroupUseCaseMock = vi.fn();
vi.mock("@rakoi/application/groups", () => ({
  createGroup: (...a: unknown[]) => createGroupUseCaseMock(...a),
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

import { createGroup } from "../create-group";

const VALID = { data: { name: "Trip to Paris" } };
const GROUP = { id: "g1", name: "Trip to Paris" };

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  createGroupUseCaseMock.mockReturnValue(Effect.succeed(GROUP));
});

describe("createGroup", () => {
  it("returns error when no session", async () => {
    requireAuthMock.mockRejectedValue(Errors.unauthorized());

    const res = await createGroup(VALID);
    expect(res.error).not.toBeNull();
    expect(res.error?.code).toBe("UNAUTHORIZED");
    expect(res.data).toBeNull();
  });

  it("rejects empty group name via validator", async () => {
    await expect(createGroup({ data: { name: "" } })).rejects.toThrow();
    await expect(createGroup({ data: { name: "   " } })).rejects.toThrow();
  });

  it("rejects names over 100 characters via validator", async () => {
    await expect(createGroup({ data: { name: "a".repeat(101) } })).rejects.toThrow();
  });

  it("calls createGroup use case with correct args", async () => {
    await createGroup(VALID);

    expect(createGroupUseCaseMock).toHaveBeenCalledWith(VALID.data, "u1", "Alice");
  });

  it("returns group data on success", async () => {
    const res = await createGroup(VALID);

    expect(res.data).toEqual(GROUP);
    expect(res.error).toBeNull();
  });

  it("returns error when use case fails", async () => {
    createGroupUseCaseMock.mockReturnValue(
      Effect.fail(new InternalError({ operation: "createGroup" })),
    );

    const res = await createGroup(VALID);

    expect(res.error).not.toBeNull();
    expect(res.error?.code).toBe("INTERNAL");
    expect(res.data).toBeNull();
  });
});
