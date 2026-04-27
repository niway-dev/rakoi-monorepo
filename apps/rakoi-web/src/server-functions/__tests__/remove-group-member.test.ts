import { describe, it, expect, vi, beforeEach } from "vitest";

const verifyActiveMembership = vi.fn();
const findById = vi.fn();
const removeMember = vi.fn();
const hasExpenseHistory = vi.fn();

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validator: ((input: unknown) => unknown) | undefined;
    const builder = {
      inputValidator(fn: (input: unknown) => unknown) {
        validator = fn;
        return builder;
      },
      handler(handler: (ctx: { data: unknown }) => Promise<unknown>) {
        return async (opts: { data: unknown }) => {
          const data = validator ? validator(opts.data) : opts.data;
          return handler({ data });
        };
      },
    };
    return builder;
  },
}));
vi.mock("@rakoi/infra-db/client", () => ({ createDatabaseClient: () => ({}) }));
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupMemberRepository: vi.fn().mockImplementation(() => ({
    verifyActiveMembership,
    findById,
    removeMember,
    hasExpenseHistory,
  })),
}));
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
}));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

import { removeGroupMember } from "../remove-group-member";

beforeEach(() => {
  verifyActiveMembership.mockReset();
  findById.mockReset();
  removeMember.mockReset();
  hasExpenseHistory.mockReset();
});

describe("removeGroupMember", () => {
  it("lets a non-admin remove an offline member with no history", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "member" });
    findById.mockResolvedValue({
      id: "m2",
      groupId: "g1",
      isOffline: true,
      userId: null,
      leftAt: null,
    });
    hasExpenseHistory.mockResolvedValue(false);
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "m2" } });
    expect(res.error).toBeNull();
    expect(removeMember).toHaveBeenCalledWith("m2");
  });

  it("blocks a non-admin from removing an offline member with history", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "member" });
    findById.mockResolvedValue({
      id: "m2",
      groupId: "g1",
      isOffline: true,
      userId: null,
      leftAt: null,
    });
    hasExpenseHistory.mockResolvedValue(true);
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "m2" } });
    expect(res.error?.message).toMatch(/admin/i);
    expect(removeMember).not.toHaveBeenCalled();
  });

  it("blocks a non-admin from removing a registered member", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "member" });
    findById.mockResolvedValue({
      id: "m2",
      groupId: "g1",
      isOffline: false,
      userId: "u9",
      leftAt: null,
    });
    hasExpenseHistory.mockResolvedValue(false);
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "m2" } });
    expect(res.error?.message).toMatch(/admin/i);
    expect(removeMember).not.toHaveBeenCalled();
  });

  it("admin can remove any member", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "admin" });
    findById.mockResolvedValue({
      id: "m2",
      groupId: "g1",
      isOffline: false,
      userId: "u9",
      leftAt: null,
    });
    hasExpenseHistory.mockResolvedValue(true);
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "m2" } });
    expect(res.error).toBeNull();
    expect(removeMember).toHaveBeenCalledWith("m2");
  });

  it("rejects removing yourself via this endpoint", async () => {
    verifyActiveMembership.mockResolvedValue({ id: "self", role: "admin", userId: "u1" });
    findById.mockResolvedValue({
      id: "self",
      groupId: "g1",
      isOffline: false,
      userId: "u1",
      leftAt: null,
    });
    const res = await removeGroupMember({ data: { groupId: "g1", memberId: "self" } });
    expect(res.error?.message).toMatch(/yourself/i);
  });
});
