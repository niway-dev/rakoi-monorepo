import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { toggleGroupPin } from "../toggle-group-pin";
import { MemberRepo } from "../../services";
import { mockMemberRepo } from "../../__tests__/mocks/repos";
import { makeMember } from "@rakoi/domain/testing";
import { NotMember, InternalError } from "../../errors";

const groupId = "grp-1";
const actorId = "usr-1";
const membershipId = "mem-1";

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

describe("toggleGroupPin", () => {
  it("returns { pinnedAt: Date } when membership was not pinned", async () => {
    const { layer, member } = makeLayer();
    const membership = makeMember({ id: membershipId, groupId, userId: actorId, pinnedAt: null });
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(membership);
    vi.mocked(member.setPinnedAt).mockResolvedValue(undefined);

    const result = await run(toggleGroupPin(groupId, actorId), layer);

    expect(result.pinnedAt).toBeInstanceOf(Date);
  });

  it("returns { pinnedAt: null } when membership was already pinned", async () => {
    const { layer, member } = makeLayer();
    const pinnedAt = new Date("2026-01-01T00:00:00Z");
    const membership = makeMember({ id: membershipId, groupId, userId: actorId, pinnedAt });
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(membership);
    vi.mocked(member.setPinnedAt).mockResolvedValue(undefined);

    const result = await run(toggleGroupPin(groupId, actorId), layer);

    expect(result.pinnedAt).toBeNull();
  });

  it("calls setPinnedAt with membership id and new value", async () => {
    const { layer, member } = makeLayer();
    const membership = makeMember({ id: membershipId, groupId, userId: actorId, pinnedAt: null });
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(membership);
    vi.mocked(member.setPinnedAt).mockResolvedValue(undefined);

    const result = await run(toggleGroupPin(groupId, actorId), layer);

    expect(member.setPinnedAt).toHaveBeenCalledWith(membershipId, result.pinnedAt);
  });

  it("calls setPinnedAt with null when unpinning", async () => {
    const { layer, member } = makeLayer();
    const pinnedAt = new Date("2026-01-01T00:00:00Z");
    const membership = makeMember({ id: membershipId, groupId, userId: actorId, pinnedAt });
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(membership);
    vi.mocked(member.setPinnedAt).mockResolvedValue(undefined);

    await run(toggleGroupPin(groupId, actorId), layer);

    expect(member.setPinnedAt).toHaveBeenCalledWith(membershipId, null);
  });

  it("fails with NotMember when actor has no active membership", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(toggleGroupPin(groupId, actorId), layer)).rejects.toBeInstanceOf(NotMember);
  });

  it("does not call setPinnedAt when actor is not a member", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(toggleGroupPin(groupId, actorId), layer)).rejects.toBeInstanceOf(NotMember);

    expect(member.setPinnedAt).not.toHaveBeenCalled();
  });

  it("fails with InternalError when verifyActiveMembership throws", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockRejectedValue(new Error("db error"));

    await expect(run(toggleGroupPin(groupId, actorId), layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });

  it("fails with InternalError when setPinnedAt throws", async () => {
    const { layer, member } = makeLayer();
    const membership = makeMember({ id: membershipId, groupId, userId: actorId, pinnedAt: null });
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(membership);
    vi.mocked(member.setPinnedAt).mockRejectedValue(new Error("db error"));

    await expect(run(toggleGroupPin(groupId, actorId), layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });
});
