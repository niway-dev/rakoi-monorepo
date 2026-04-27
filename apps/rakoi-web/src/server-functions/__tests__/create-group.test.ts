import { describe, it, expect, vi, beforeEach } from "vitest";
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

const generateInviteCodeMock = vi.fn().mockReturnValue("TESTCODE");
vi.mock("@rakoi/domain/constants", () => ({
  generateInviteCode: (...a: unknown[]) => generateInviteCodeMock(...a),
}));

const inviteRepoMock = { create: vi.fn().mockResolvedValue({ code: "TESTCODE" }) };
const groupRepoMock = {};
const memberRepoMock = {};
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupRepository: vi.fn(() => groupRepoMock),
  GroupMemberRepository: vi.fn(() => memberRepoMock),
  GroupInviteRepository: vi.fn(() => inviteRepoMock),
}));

import { createGroup } from "../create-group";

const VALID = { data: { name: "Trip to Paris" } };

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
  generateInviteCodeMock.mockReturnValue("TESTCODE");
  inviteRepoMock.create.mockResolvedValue({ code: "TESTCODE" });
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

  it("calls createGroup use case with correct args", async () => {
    createGroupUseCaseMock.mockResolvedValue({
      data: { id: "g1", name: "Trip to Paris" },
      error: null,
    });

    await createGroup(VALID);

    expect(createGroupUseCaseMock).toHaveBeenCalledWith(
      { groupRepo: groupRepoMock, memberRepo: memberRepoMock },
      VALID.data,
      "u1",
      "Alice",
    );
  });

  it("calls GroupInviteRepository.create with the generated invite code", async () => {
    createGroupUseCaseMock.mockResolvedValue({
      data: { id: "g1", name: "Trip to Paris" },
      error: null,
    });

    await createGroup(VALID);

    expect(inviteRepoMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "TESTCODE",
        groupId: "g1",
      }),
    );
  });

  it("returns group data on success", async () => {
    const groupData = { id: "g1", name: "Trip to Paris" };
    createGroupUseCaseMock.mockResolvedValue({ data: groupData, error: null });

    const res = await createGroup(VALID);

    expect(res.data).toEqual(groupData);
    expect(res.error).toBeNull();
  });

  it("returns error when use case fails", async () => {
    createGroupUseCaseMock.mockResolvedValue({ data: null, error: { message: "DB write failed" } });

    const res = await createGroup(VALID);

    expect(res.error).not.toBeNull();
    expect(res.error?.code).toBe("INTERNAL");
    expect(res.data).toBeNull();
    expect(inviteRepoMock.create).not.toHaveBeenCalled();
  });
});
