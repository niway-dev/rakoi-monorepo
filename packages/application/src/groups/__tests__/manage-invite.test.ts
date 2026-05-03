import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { updateInviteSettings, regenerateInviteCode } from "../manage-invite";
import { mockMemberRepo, mockInviteRepo } from "../../__tests__/mocks/repos";
import { MemberRepo, GroupInviteRepo } from "../../services";
import { NotMember, NotAdmin, InviteNotFound } from "../../errors";

function makeLayer(
  overrides: {
    member?: ReturnType<typeof mockMemberRepo>;
    invite?: ReturnType<typeof mockInviteRepo>;
  } = {},
) {
  const member = overrides.member ?? mockMemberRepo();
  const invite = overrides.invite ?? mockInviteRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(MemberRepo, member),
      Layer.succeed(GroupInviteRepo, invite),
    ),
    member,
    invite,
  };
}

function run<A, E>(
  effect: Effect.Effect<A, E, MemberRepo | GroupInviteRepo>,
  layer: Layer.Layer<MemberRepo | GroupInviteRepo>,
) {
  return Effect.runPromise(Effect.provide(effect, layer));
}

describe("updateInviteSettings", () => {
  it("fails with NotMember when user has no active membership", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(
      run(updateInviteSettings("g1", { maxUses: 5, expiresInDays: 7 }, "u1"), layer),
    ).rejects.toBeInstanceOf(NotMember);
  });

  it("fails with NotAdmin when user is a member but not admin", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    await expect(
      run(updateInviteSettings("g1", { maxUses: 5, expiresInDays: 7 }, "u1"), layer),
    ).rejects.toBeInstanceOf(NotAdmin);
  });

  it("fails with InviteNotFound when no active invite exists", async () => {
    const { layer, member, invite } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(invite.findActiveByGroupId).mockResolvedValue(null);

    await expect(
      run(updateInviteSettings("g1", { maxUses: 5, expiresInDays: 7 }, "u1"), layer),
    ).rejects.toBeInstanceOf(InviteNotFound);
  });

  it("calls updateSettings with maxUses and computed expiresAt", async () => {
    const { layer, member, invite } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(invite.findActiveByGroupId).mockResolvedValue({ id: "inv1" } as never);
    vi.mocked(invite.updateSettings).mockResolvedValue(undefined);

    const result = await run(
      updateInviteSettings("g1", { maxUses: 10, expiresInDays: 7 }, "u1"),
      layer,
    );
    expect(result).toEqual({ updated: true });
    expect(invite.updateSettings).toHaveBeenCalledWith(
      "inv1",
      expect.objectContaining({ maxUses: 10, expiresAt: expect.any(Date) }),
    );
  });

  it("calls updateSettings with null expiresAt when expiresInDays is null", async () => {
    const { layer, member, invite } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(invite.findActiveByGroupId).mockResolvedValue({ id: "inv1" } as never);
    vi.mocked(invite.updateSettings).mockResolvedValue(undefined);

    await run(updateInviteSettings("g1", { maxUses: null, expiresInDays: null }, "u1"), layer);
    expect(invite.updateSettings).toHaveBeenCalledWith("inv1", { maxUses: null, expiresAt: null });
  });
});

describe("regenerateInviteCode", () => {
  it("fails with NotMember when user has no active membership", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(regenerateInviteCode("g1", "u1"), layer)).rejects.toBeInstanceOf(NotMember);
  });

  it("fails with NotAdmin when user is a member but not admin", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    await expect(run(regenerateInviteCode("g1", "u1"), layer)).rejects.toBeInstanceOf(NotAdmin);
  });

  it("deactivates old invite and creates a new one", async () => {
    const { layer, member, invite } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(invite.findActiveByGroupId).mockResolvedValue({
      id: "old-inv",
      code: "OLDCODE",
    } as never);
    vi.mocked(invite.deactivate).mockResolvedValue(undefined);
    vi.mocked(invite.create).mockResolvedValue({ id: "new-inv", code: "NEWCODE" } as never);

    const result = await run(regenerateInviteCode("g1", "u1"), layer);
    expect(invite.deactivate).toHaveBeenCalledWith("old-inv");
    expect(invite.create).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: "g1", createdBy: "u1" }),
    );
    expect(result).toEqual({ code: "NEWCODE" });
  });

  it("creates new invite without deactivating when no existing invite", async () => {
    const { layer, member, invite } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(invite.findActiveByGroupId).mockResolvedValue(null);
    vi.mocked(invite.create).mockResolvedValue({ id: "new-inv", code: "FRESHCODE" } as never);

    const result = await run(regenerateInviteCode("g1", "u1"), layer);
    expect(invite.deactivate).not.toHaveBeenCalled();
    expect(invite.create).toHaveBeenCalled();
    expect(result).toEqual({ code: "FRESHCODE" });
  });
});
