import { describe, it, expect, vi, beforeEach } from "vitest";

const findActiveByCode = vi.fn();
const findById = vi.fn();
const getActiveMemberCount = vi.fn();
const findByGroupAndUser = vi.fn();
const listUnclaimedOfflineMembers = vi.fn();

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
vi.mock("@rakoi/infra-db/client", () => ({
  createDatabaseClient: () => ({}),
}));
vi.mock("@rakoi/infra-db/repositories", () => ({
  GroupInviteRepository: vi.fn().mockImplementation(() => ({ findActiveByCode })),
  GroupRepository: vi.fn().mockImplementation(() => ({ findById })),
  GroupMemberRepository: vi.fn().mockImplementation(() => ({
    getActiveMemberCount,
    findByGroupAndUser,
    listUnclaimedOfflineMembers,
  })),
}));
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "u1", name: "User" } }),
}));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

import { getGroupByInviteCode } from "../get-group-by-invite-code";

beforeEach(() => {
  findActiveByCode.mockReset();
  findById.mockReset();
  getActiveMemberCount.mockReset();
  findByGroupAndUser.mockReset();
  listUnclaimedOfflineMembers.mockReset();
});

describe("getGroupByInviteCode", () => {
  it("returns userMembershipStatus='active' when user is an active member", async () => {
    findActiveByCode.mockResolvedValue({ id: "i1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G", description: null, currencyCode: "PEN" });
    getActiveMemberCount.mockResolvedValue(3);
    findByGroupAndUser.mockResolvedValue({ id: "m1", leftAt: null });
    listUnclaimedOfflineMembers.mockResolvedValue([]);
    const res = await getGroupByInviteCode({ data: { inviteCode: "ABC123" } });
    expect(res.data?.userMembershipStatus).toBe("active");
    expect(res.data?.offlineMembers).toEqual([]);
  });

  it("returns userMembershipStatus='left' when leftAt is set", async () => {
    findActiveByCode.mockResolvedValue({ id: "i1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G", description: null, currencyCode: "PEN" });
    getActiveMemberCount.mockResolvedValue(3);
    findByGroupAndUser.mockResolvedValue({ id: "m1", leftAt: new Date() });
    listUnclaimedOfflineMembers.mockResolvedValue([]);
    const res = await getGroupByInviteCode({ data: { inviteCode: "ABC123" } });
    expect(res.data?.userMembershipStatus).toBe("left");
  });

  it("returns userMembershipStatus='none' and offlineMembers when not a member", async () => {
    findActiveByCode.mockResolvedValue({ id: "i1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G", description: null, currencyCode: "PEN" });
    getActiveMemberCount.mockResolvedValue(3);
    findByGroupAndUser.mockResolvedValue(null);
    listUnclaimedOfflineMembers.mockResolvedValue([
      { id: "m2", displayName: "newton" },
      { id: "m3", displayName: "jp" },
    ]);
    const res = await getGroupByInviteCode({ data: { inviteCode: "ABC123" } });
    expect(res.data?.userMembershipStatus).toBe("none");
    expect(res.data?.offlineMembers).toHaveLength(2);
    expect(res.data?.offlineMembers[0]).toMatchObject({ id: "m2", displayName: "newton" });
  });

  it("returns 404-style error when code is unknown", async () => {
    findActiveByCode.mockResolvedValue(null);
    const res = await getGroupByInviteCode({ data: { inviteCode: "BAD" } });
    expect(res.error).not.toBeNull();
  });
});
