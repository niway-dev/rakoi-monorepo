import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { removeGroupMember } from "../remove-group-member";
import { MemberRepo } from "../../services";
import { mockMemberRepo } from "../../__tests__/mocks/repos";
import { makeMember } from "@rakoi/domain/testing";
import { NotMember, MemberNotFound, NotAdmin, InternalError } from "../../errors";

const groupId = "grp-1";
const actorId = "usr-actor";
const memberId = "mem-target";

const adminMembership = makeMember({ id: "mem-actor", groupId, userId: actorId, role: "admin" });
const nonAdminMembership = makeMember({
  id: "mem-actor",
  groupId,
  userId: actorId,
  role: "member",
});

const offlineTarget = makeMember({
  id: memberId,
  groupId,
  userId: null,
  isOffline: true,
  leftAt: null,
});
const registeredTarget = makeMember({
  id: memberId,
  groupId,
  userId: "usr-other",
  isOffline: false,
  leftAt: null,
});

function makeLayer(overrides: { member?: ReturnType<typeof mockMemberRepo> } = {}) {
  const member = overrides.member ?? mockMemberRepo();
  return {
    layer: Layer.succeed(MemberRepo, member),
    member,
  };
}

function run<T, E>(effect: Effect.Effect<T, E, MemberRepo>, layer = makeLayer().layer) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

describe("removeGroupMember", () => {
  it("returns { memberId } on success (admin removing registered member)", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(adminMembership);
    vi.mocked(member.findById).mockResolvedValue(registeredTarget);
    vi.mocked(member.removeMember).mockResolvedValue(undefined);

    const result = await run(removeGroupMember(groupId, memberId, actorId), layer);

    expect(result).toEqual({ memberId });
  });

  it("calls removeMember with the target memberId", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(adminMembership);
    vi.mocked(member.findById).mockResolvedValue(registeredTarget);
    vi.mocked(member.removeMember).mockResolvedValue(undefined);

    await run(removeGroupMember(groupId, memberId, actorId), layer);

    expect(member.removeMember).toHaveBeenCalledWith(memberId);
  });

  it("fails with NotMember when actor has no active membership", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(removeGroupMember(groupId, memberId, actorId), layer)).rejects.toBeInstanceOf(
      NotMember,
    );
  });

  it("fails with MemberNotFound when target does not exist", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(adminMembership);
    vi.mocked(member.findById).mockResolvedValue(null);

    await expect(run(removeGroupMember(groupId, memberId, actorId), layer)).rejects.toBeInstanceOf(
      MemberNotFound,
    );
  });

  it("fails with MemberNotFound when target belongs to a different group", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(adminMembership);
    vi.mocked(member.findById).mockResolvedValue(
      makeMember({ id: memberId, groupId: "other-group", userId: "u9", leftAt: null }),
    );

    await expect(run(removeGroupMember(groupId, memberId, actorId), layer)).rejects.toBeInstanceOf(
      MemberNotFound,
    );
  });

  it("fails with InternalError when target has already been removed (leftAt set)", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(adminMembership);
    vi.mocked(member.findById).mockResolvedValue(
      makeMember({ id: memberId, groupId, leftAt: new Date() }),
    );

    await expect(run(removeGroupMember(groupId, memberId, actorId), layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });

  it("fails with InternalError when actor tries to remove themselves", async () => {
    const selfMember = makeMember({ id: memberId, groupId, userId: actorId, leftAt: null });
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(adminMembership);
    vi.mocked(member.findById).mockResolvedValue(selfMember);

    await expect(run(removeGroupMember(groupId, memberId, actorId), layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });

  it("non-admin can remove an offline member with no expense history", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(nonAdminMembership);
    vi.mocked(member.findById).mockResolvedValue(offlineTarget);
    vi.mocked(member.hasExpenseHistory).mockResolvedValue(false);
    vi.mocked(member.removeMember).mockResolvedValue(undefined);

    const result = await run(removeGroupMember(groupId, memberId, actorId), layer);

    expect(result).toEqual({ memberId });
  });

  it("fails with NotAdmin when non-admin tries to remove a registered member", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(nonAdminMembership);
    vi.mocked(member.findById).mockResolvedValue(registeredTarget);
    vi.mocked(member.hasExpenseHistory).mockResolvedValue(false);

    await expect(run(removeGroupMember(groupId, memberId, actorId), layer)).rejects.toBeInstanceOf(
      NotAdmin,
    );
  });

  it("fails with NotAdmin when non-admin tries to remove offline member with expense history", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(nonAdminMembership);
    vi.mocked(member.findById).mockResolvedValue(offlineTarget);
    vi.mocked(member.hasExpenseHistory).mockResolvedValue(true);

    await expect(run(removeGroupMember(groupId, memberId, actorId), layer)).rejects.toBeInstanceOf(
      NotAdmin,
    );
  });

  it("admin can remove an offline member with expense history", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(adminMembership);
    vi.mocked(member.findById).mockResolvedValue(offlineTarget);
    vi.mocked(member.removeMember).mockResolvedValue(undefined);

    const result = await run(removeGroupMember(groupId, memberId, actorId), layer);

    expect(result).toEqual({ memberId });
  });

  it("fails with InternalError when removeMember throws", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(adminMembership);
    vi.mocked(member.findById).mockResolvedValue(registeredTarget);
    vi.mocked(member.removeMember).mockRejectedValue(new Error("db error"));

    await expect(run(removeGroupMember(groupId, memberId, actorId), layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });
});
