import { describe, it, expect, vi, beforeEach } from "vitest";

const findActiveByCode = vi.fn();
const incrementUseCount = vi.fn();
const findById = vi.fn();
const findByGroupAndUser = vi.fn();
const addMember = vi.fn();
const rejoin = vi.fn();
const claimOfflineMember = vi.fn();
const getActiveMembersWithUserInfo = vi.fn().mockResolvedValue([]);
const createMany = vi.fn().mockResolvedValue(undefined);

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
  GroupInviteRepository: vi
    .fn()
    .mockImplementation(() => ({ findActiveByCode, incrementUseCount })),
  GroupRepository: vi.fn().mockImplementation(() => ({ findById })),
  GroupMemberRepository: vi.fn().mockImplementation(() => ({
    findByGroupAndUser,
    addMember,
    rejoin,
    claimOfflineMember,
    getActiveMembersWithUserInfo,
  })),
  NotificationRepository: vi.fn().mockImplementation(() => ({ createMany })),
}));
vi.mock("@/lib/auth/require-auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "user-1", name: "Alice" } }),
}));
vi.mock("@/env/server", () => ({ env: { DATABASE_URL: "x" } }));

import { joinGroup } from "../join-group";

beforeEach(() => {
  findActiveByCode.mockReset();
  incrementUseCount.mockReset();
  findById.mockReset();
  findByGroupAndUser.mockReset();
  addMember.mockReset();
  rejoin.mockReset();
  claimOfflineMember.mockReset();
});

describe("joinGroup", () => {
  it("claims an offline member when claimMemberId provided", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue(null);
    claimOfflineMember.mockResolvedValue({ memberId: "m1", groupId: "g1" });

    const res = await joinGroup({ data: { inviteCode: "CODE", claimMemberId: "m1" } });

    expect(claimOfflineMember).toHaveBeenCalledWith({
      groupId: "g1",
      memberId: "m1",
      userId: "user-1",
    });
    expect(incrementUseCount).toHaveBeenCalledWith("inv1");
    expect(res.data).toMatchObject({ groupId: "g1" });
  });

  it("rejects claim when claim repo throws conflict", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue(null);
    claimOfflineMember.mockRejectedValue(new Error("Member already claimed"));

    const res = await joinGroup({ data: { inviteCode: "CODE", claimMemberId: "m1" } });
    expect(res.error?.message).toMatch(/already claimed/i);
    expect(incrementUseCount).not.toHaveBeenCalled();
  });

  it("calls addMember when no claimMemberId and no prior membership", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue(null);

    const res = await joinGroup({ data: { inviteCode: "CODE" } });

    expect(addMember).toHaveBeenCalledWith("g1", "user-1", "Alice", "member");
    expect(claimOfflineMember).not.toHaveBeenCalled();
    expect(res.data).toMatchObject({ groupId: "g1" });
  });

  it("calls rejoin when leftAt is set and no claimMemberId", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue({ id: "m9", leftAt: new Date() });

    await joinGroup({ data: { inviteCode: "CODE" } });

    expect(rejoin).toHaveBeenCalledWith("m9");
    expect(addMember).not.toHaveBeenCalled();
  });

  it("returns early when user already an active member and no claimMemberId", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue({ id: "m9", leftAt: null });

    await joinGroup({ data: { inviteCode: "CODE" } });

    expect(addMember).not.toHaveBeenCalled();
    expect(rejoin).not.toHaveBeenCalled();
    expect(claimOfflineMember).not.toHaveBeenCalled();
    expect(incrementUseCount).not.toHaveBeenCalled();
  });

  it("rejects claim when user is already an active member", async () => {
    findActiveByCode.mockResolvedValue({ id: "inv1", groupId: "g1" });
    findById.mockResolvedValue({ id: "g1", name: "G" });
    findByGroupAndUser.mockResolvedValue({ id: "m9", leftAt: null });

    const res = await joinGroup({ data: { inviteCode: "CODE", claimMemberId: "m1" } });
    expect(res.error?.message).toMatch(/already a member/i);
    expect(claimOfflineMember).not.toHaveBeenCalled();
  });
});
