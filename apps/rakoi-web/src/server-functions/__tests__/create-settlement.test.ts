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

const requireAuthMock = vi.fn().mockResolvedValue({ user: { id: "u1" } });
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: (...a: unknown[]) => requireAuthMock(...a),
}));

const createSettlementUseCaseMock = vi.fn();
vi.mock("@rakoi/application/settlements", () => ({
  createSettlement: (...a: unknown[]) => createSettlementUseCaseMock(...a),
}));

const memberRepoMock = {};
const settlementRepoMock = {};
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  SettlementRepository: vi.fn(() => settlementRepoMock),
}));

import { createSettlement } from "../create-settlement";

const VALID = { data: { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 500 } };

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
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
    createSettlementUseCaseMock.mockResolvedValue({ data: settlement, error: null });

    const result = await createSettlement(VALID);

    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ id: "s1" });
    expect(createSettlementUseCaseMock).toHaveBeenCalledWith(
      expect.objectContaining({ memberRepo: memberRepoMock, settlementRepo: settlementRepoMock }),
      { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 500 },
      "u1",
    );
  });

  it("returns error when use case returns NOT_MEMBER", async () => {
    createSettlementUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "NOT_MEMBER", message: "Not a member of this group" },
    });

    const result = await createSettlement(VALID);

    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("returns error when use case returns NOT_PARTY", async () => {
    createSettlementUseCaseMock.mockResolvedValue({
      data: null,
      error: { code: "NOT_PARTY", message: "You can only create settlements you are a party to" },
    });

    const result = await createSettlement(VALID);

    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("FORBIDDEN");
  });
});
