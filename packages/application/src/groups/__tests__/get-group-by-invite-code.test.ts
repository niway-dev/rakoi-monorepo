import { describe, it, expect, vi } from "vitest";
import { Cause, Effect, Exit, Layer } from "effect";
import { getGroupByInviteCode } from "../get-group-by-invite-code";
import { mockGroupRepo, mockMemberRepo, mockInviteRepo } from "../../__tests__/mocks/repos";
import { GroupRepo, MemberRepo, GroupInviteRepo } from "../../services";
import { InviteNotFound, GroupNotFound } from "../../errors";

function makeLayer(
  overrides: {
    group?: ReturnType<typeof mockGroupRepo>;
    member?: ReturnType<typeof mockMemberRepo>;
    invite?: ReturnType<typeof mockInviteRepo>;
  } = {},
) {
  const group = overrides.group ?? mockGroupRepo();
  const member = overrides.member ?? mockMemberRepo();
  const invite = overrides.invite ?? mockInviteRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(GroupRepo, group),
      Layer.succeed(MemberRepo, member),
      Layer.succeed(GroupInviteRepo, invite),
    ),
    group,
    member,
    invite,
  };
}

function run<A, E>(
  effect: Effect.Effect<A, E, GroupRepo | MemberRepo | GroupInviteRepo>,
  layer: Layer.Layer<GroupRepo | MemberRepo | GroupInviteRepo>,
) {
  return Effect.runPromise(Effect.provide(effect, layer));
}

async function runFail<A, E>(
  effect: Effect.Effect<A, E, GroupRepo | MemberRepo | GroupInviteRepo>,
  layer: Layer.Layer<GroupRepo | MemberRepo | GroupInviteRepo>,
) {
  const exit = await Effect.runPromiseExit(Effect.provide(effect, layer));
  if (Exit.isFailure(exit)) {
    const result = Cause.findError(exit.cause);
    if (result._tag === "Success") return result.success;
  }
  throw new Error("Expected failure but got success");
}

describe("getGroupByInviteCode", () => {
  it("fails with InviteNotFound when invite code is unknown", async () => {
    const { layer, invite } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue(null);

    const error = await runFail(getGroupByInviteCode("BADCODE", "u1"), layer);
    expect(error).toBeInstanceOf(InviteNotFound);
  });

  it("fails with GroupNotFound when group is missing", async () => {
    const { layer, invite, group } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "i1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue(null);

    const error = await runFail(getGroupByInviteCode("CODE", "u1"), layer);
    expect(error).toBeInstanceOf(GroupNotFound);
  });

  it("returns userMembershipStatus='active' when user is an active member", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "i1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({
      id: "g1",
      name: "G",
      description: null,
      currencyCode: "PEN",
    } as never);
    vi.mocked(member.getActiveMemberCount).mockResolvedValue(3);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue({ id: "m1", leftAt: null } as never);

    const result = await run(getGroupByInviteCode("CODE", "u1"), layer);
    expect(result.userMembershipStatus).toBe("active");
    expect(result.offlineMembers).toEqual([]);
    expect(member.listUnclaimedOfflineMembers).not.toHaveBeenCalled();
  });

  it("returns userMembershipStatus='left' when leftAt is set", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "i1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({
      id: "g1",
      name: "G",
      description: null,
      currencyCode: "PEN",
    } as never);
    vi.mocked(member.getActiveMemberCount).mockResolvedValue(2);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue({
      id: "m1",
      leftAt: new Date(),
    } as never);

    const result = await run(getGroupByInviteCode("CODE", "u1"), layer);
    expect(result.userMembershipStatus).toBe("left");
    expect(member.listUnclaimedOfflineMembers).not.toHaveBeenCalled();
  });

  it("returns userMembershipStatus='none' and lists offline members when not a member", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "i1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({
      id: "g1",
      name: "G",
      description: null,
      currencyCode: "PEN",
    } as never);
    vi.mocked(member.getActiveMemberCount).mockResolvedValue(3);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue(null);
    vi.mocked(member.listUnclaimedOfflineMembers).mockResolvedValue([
      { id: "m2", displayName: "newton" } as never,
      { id: "m3", displayName: "jp" } as never,
    ]);

    const result = await run(getGroupByInviteCode("CODE", "u1"), layer);
    expect(result.userMembershipStatus).toBe("none");
    expect(result.offlineMembers).toHaveLength(2);
    expect(result.offlineMembers[0]).toMatchObject({ id: "m2", displayName: "newton" });
  });

  it("returns full group preview shape", async () => {
    const { layer, invite, group, member } = makeLayer();
    vi.mocked(invite.findActiveByCode).mockResolvedValue({ id: "i1", groupId: "g1" } as never);
    vi.mocked(group.findById).mockResolvedValue({
      id: "g1",
      name: "Test Group",
      description: "A test",
      currencyCode: "USD",
    } as never);
    vi.mocked(member.getActiveMemberCount).mockResolvedValue(5);
    vi.mocked(member.findByGroupAndUser).mockResolvedValue(null);
    vi.mocked(member.listUnclaimedOfflineMembers).mockResolvedValue([]);

    const result = await run(getGroupByInviteCode("CODE", "u1"), layer);
    expect(result.group).toMatchObject({
      id: "g1",
      name: "Test Group",
      description: "A test",
      memberCount: 5,
      currencyCode: "USD",
    });
  });
});
