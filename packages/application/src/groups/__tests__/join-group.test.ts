import { describe, it, expect, vi } from "vitest";
import { Cause, Effect, Exit, Layer } from "effect";
import { joinGroup } from "../join-group";
import {
  mockGroupRepo,
  mockMemberRepo,
  mockInviteRepo,
  mockNotificationRepo,
} from "../../__tests__/mocks/repos";
import { GroupRepo, MemberRepo, GroupInviteRepo, NotificationRepo } from "../../services";
import { InviteNotFound, GroupNotFound, AlreadyMember } from "../../errors";
import { InternalError } from "../../errors";

function makeLayer(
  overrides: {
    group?: ReturnType<typeof mockGroupRepo>;
    member?: ReturnType<typeof mockMemberRepo>;
    invite?: ReturnType<typeof mockInviteRepo>;
    notification?: ReturnType<typeof mockNotificationRepo>;
  } = {},
) {
  const group = overrides.group ?? mockGroupRepo();
  const member = overrides.member ?? mockMemberRepo();
  const invite = overrides.invite ?? mockInviteRepo();
  const notification = overrides.notification ?? mockNotificationRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(GroupRepo, group),
      Layer.succeed(MemberRepo, member),
      Layer.succeed(GroupInviteRepo, invite),
      Layer.succeed(NotificationRepo, notification),
    ),
    group,
    member,
    invite,
    notification,
  };
}

function run<A, E>(
  effect: Effect.Effect<A, E, GroupRepo | MemberRepo | GroupInviteRepo | NotificationRepo>,
  layer: Layer.Layer<GroupRepo | MemberRepo | GroupInviteRepo | NotificationRepo>,
) {
  return Effect.runPromise(Effect.provide(effect, layer));
}

async function runFail<A, E>(
  effect: Effect.Effect<A, E, GroupRepo | MemberRepo | GroupInviteRepo | NotificationRepo>,
  layer: Layer.Layer<GroupRepo | MemberRepo | GroupInviteRepo | NotificationRepo>,
) {
  const exit = await Effect.runPromiseExit(Effect.provide(effect, layer));
  if (Exit.isFailure(exit)) {
    const result = Cause.findError(exit.cause);
    if (result._tag === "Success") return result.success;
  }
  throw new Error("Expected failure but got success");
}

describe("joinGroup", () => {
  it("fails with InviteNotFound when invite code is unknown", async () => {
    const { layer, invite } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue(null);

    const error = await runFail(joinGroup("BADCODE", undefined, "u1", "Alice"), layer);
    expect(error).toBeInstanceOf(InviteNotFound);
  });

  it("fails with GroupNotFound when group is missing", async () => {
    const { layer, invite, group } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "inv1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue(null);

    const error = await runFail(joinGroup("CODE", undefined, "u1", "Alice"), layer);
    expect(error).toBeInstanceOf(GroupNotFound);
  });

  it("returns groupId idempotently when user is already an active member (no claimMemberId)", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "inv1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({ id: "g1", name: "Test" } as never);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue({ id: "m1", leftAt: null } as never);

    const result = await run(joinGroup("CODE", undefined, "u1", "Alice"), layer);
    expect(result).toEqual({ groupId: "g1", groupName: "Test" });
    expect(member.addMember).not.toHaveBeenCalled();
    expect(member.rejoin).not.toHaveBeenCalled();
    expect(invite.incrementUseCount).not.toHaveBeenCalled();
  });

  it("calls rejoin when user previously left and no claimMemberId", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "inv1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({ id: "g1", name: "Test" } as never);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue({
      id: "m9",
      leftAt: new Date(),
    } as never);
    vi.mocked(member.rejoin).mockResolvedValue(undefined as never);
    vi.mocked(invite.incrementUseCount).mockResolvedValue(undefined);
    vi.mocked(member.getActiveMembersWithUserInfo).mockResolvedValue([]);

    const result = await run(joinGroup("CODE", undefined, "u1", "Alice"), layer);
    expect(result).toEqual({ groupId: "g1", groupName: "Test" });
    expect(member.rejoin).toHaveBeenCalledWith("m9");
    expect(member.addMember).not.toHaveBeenCalled();
    expect(invite.incrementUseCount).toHaveBeenCalledWith("inv1");
  });

  it("calls addMember when user has no membership and no claimMemberId", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "inv1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({ id: "g1", name: "Test" } as never);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue(null);
    vi.mocked(member.addMember).mockResolvedValue(undefined as never);
    vi.mocked(invite.incrementUseCount).mockResolvedValue(undefined);
    vi.mocked(member.getActiveMembersWithUserInfo).mockResolvedValue([]);

    const result = await run(joinGroup("CODE", undefined, "u1", "Alice"), layer);
    expect(result).toEqual({ groupId: "g1", groupName: "Test" });
    expect(member.addMember).toHaveBeenCalledWith("g1", "u1", "Alice", "member");
    expect(invite.incrementUseCount).toHaveBeenCalledWith("inv1");
  });

  it("notifies admins (excluding actor) after new member joins", async () => {
    const { layer, invite, group, member, notification } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "inv1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({ id: "g1", name: "Grupo" } as never);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue(null);
    vi.mocked(member.addMember).mockResolvedValue(undefined as never);
    vi.mocked(invite.incrementUseCount).mockResolvedValue(undefined);
    vi.mocked(member.getActiveMembersWithUserInfo).mockResolvedValue([
      { role: "admin", userId: "admin-1", memberId: "m-admin" } as never,
      { role: "admin", userId: "u1", memberId: "m-actor" } as never, // actor — should be excluded
      { role: "member", userId: "other", memberId: "m-other" } as never,
    ]);
    vi.mocked(notification.createMany).mockResolvedValue(undefined);

    await run(joinGroup("CODE", undefined, "u1", "Alice"), layer);
    expect(notification.createMany).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ userId: "admin-1" })]),
    );
    const calls = vi.mocked(notification.createMany).mock.calls[0]![0]!;
    const notifiedIds = calls.map((n) => n.userId);
    expect(notifiedIds).not.toContain("u1");
  });

  it("fails with AlreadyMember when claimMemberId given but user is already active", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "inv1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({ id: "g1", name: "Test" } as never);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue({ id: "m1", leftAt: null } as never);

    const error = await runFail(joinGroup("CODE", "offline-m1", "u1", "Alice"), layer);
    expect(error).toBeInstanceOf(AlreadyMember);
  });

  it("claims offline member when claimMemberId provided and user is not yet active", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "inv1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({ id: "g1", name: "Test" } as never);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue(null);
    vi.mocked(member.claimOfflineMember).mockResolvedValue(undefined as never);
    vi.mocked(invite.incrementUseCount).mockResolvedValue(undefined);

    const result = await run(joinGroup("CODE", "offline-m1", "u1", "Alice"), layer);
    expect(result).toEqual({ groupId: "g1", groupName: "Test" });
    expect(member.claimOfflineMember).toHaveBeenCalledWith({
      groupId: "g1",
      memberId: "offline-m1",
      userId: "u1",
    });
    expect(invite.incrementUseCount).toHaveBeenCalledWith("inv1");
  });

  it("fails with InternalError when claimOfflineMember throws", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "inv1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({ id: "g1", name: "Test" } as never);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue(null);
    vi.mocked(member.claimOfflineMember).mockRejectedValue(new Error("Member already claimed"));

    const error = await runFail(joinGroup("CODE", "offline-m1", "u1", "Alice"), layer);
    expect(error).toBeInstanceOf(InternalError);
  });
});
