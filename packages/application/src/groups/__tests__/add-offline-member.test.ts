import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { addOfflineMember } from "../add-offline-member";
import { MemberRepo } from "../../services";
import { mockMemberRepo } from "../../__tests__/mocks/repos";
import { makeMember } from "@rakoi/domain/testing";
import { NotMember, InternalError } from "../../errors";

const groupId = "grp-1";
const actorId = "usr-1";
const displayName = "Pedro Quispe";

const testMembership = makeMember({ id: "mem-1", groupId, userId: actorId });
const testNewMember = makeMember({
  id: "mem-2",
  groupId,
  userId: null,
  isOffline: true,
  displayName,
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

describe("addOfflineMember", () => {
  it("returns new member on success", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(testMembership);
    vi.mocked(member.addOfflineMember).mockResolvedValue(testNewMember);

    const result = await run(addOfflineMember(groupId, displayName, actorId), layer);

    expect(result).toEqual(testNewMember);
  });

  it("calls addOfflineMember with correct args", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(testMembership);
    vi.mocked(member.addOfflineMember).mockResolvedValue(testNewMember);

    await run(addOfflineMember(groupId, displayName, actorId), layer);

    expect(member.addOfflineMember).toHaveBeenCalledWith(groupId, displayName, actorId);
  });

  it("fails with NotMember when actor has no active membership", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(
      run(addOfflineMember(groupId, displayName, actorId), layer),
    ).rejects.toBeInstanceOf(NotMember);
  });

  it("does not call addOfflineMember when actor is not a member", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(
      run(addOfflineMember(groupId, displayName, actorId), layer),
    ).rejects.toBeInstanceOf(NotMember);

    expect(member.addOfflineMember).not.toHaveBeenCalled();
  });

  it("fails with InternalError when verifyActiveMembership throws", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockRejectedValue(new Error("db error"));

    await expect(
      run(addOfflineMember(groupId, displayName, actorId), layer),
    ).rejects.toBeInstanceOf(InternalError);
  });

  it("fails with InternalError when addOfflineMember throws", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(testMembership);
    vi.mocked(member.addOfflineMember).mockRejectedValue(new Error("db error"));

    await expect(
      run(addOfflineMember(groupId, displayName, actorId), layer),
    ).rejects.toBeInstanceOf(InternalError);
  });
});
