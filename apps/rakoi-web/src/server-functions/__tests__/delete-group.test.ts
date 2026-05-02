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

const groupRepoDeleteMock = vi.fn().mockResolvedValue(undefined);
const groupRepoMock = { delete: groupRepoDeleteMock };
const memberRepoVerifyMock = vi.fn();
const memberRepoMock = { verifyActiveMembership: memberRepoVerifyMock };

vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupRepository: vi.fn(() => groupRepoMock),
  GroupMemberRepository: vi.fn(() => memberRepoMock),
}));

import { deleteGroup } from "../delete-group";

beforeEach(() => {
  vi.clearAllMocks();
  requireAuthMock.mockResolvedValue({ user: { id: "u1" } });
  groupRepoDeleteMock.mockResolvedValue(undefined);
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

  it("rejects missing groupId via validator", async () => {
    await expect(deleteGroup({ data: {} } as never)).rejects.toThrow();
  });

  it("returns FORBIDDEN error when not a group member", async () => {
    memberRepoVerifyMock.mockResolvedValue(null);
    const res = await deleteGroup({ data: { groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("returns FORBIDDEN error when member is not admin", async () => {
    memberRepoVerifyMock.mockResolvedValue({ role: "member" });
    const res = await deleteGroup({ data: { groupId: "g1" } });
    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("FORBIDDEN");
  });

  it("calls groupRepo.delete and returns success when user is admin", async () => {
    memberRepoVerifyMock.mockResolvedValue({ role: "admin" });
    const res = await deleteGroup({ data: { groupId: "g1" } });
    expect(requireAuthMock).toHaveBeenCalled();
    expect(memberRepoVerifyMock).toHaveBeenCalledWith("g1", "u1");
    expect(groupRepoDeleteMock).toHaveBeenCalledWith("g1");
    expect(res.data).toEqual({ success: true });
    expect(res.error).toBeNull();
  });
});
