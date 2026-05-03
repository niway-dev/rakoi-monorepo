import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { GroupRepo, MemberRepo } from "../../services";
import { mockGroupRepo, mockMemberRepo } from "../../__tests__/mocks/repos";
import { NotMember, NotAdmin, InternalError } from "../../errors";
import { updateGroup } from "../update-group";

function makeLayer(
  overrides: {
    group?: ReturnType<typeof mockGroupRepo>;
    member?: ReturnType<typeof mockMemberRepo>;
  } = {},
) {
  const group = overrides.group ?? mockGroupRepo();
  const member = overrides.member ?? mockMemberRepo();
  return {
    layer: Layer.mergeAll(Layer.succeed(GroupRepo, group), Layer.succeed(MemberRepo, member)),
    group,
    member,
  };
}

const ACTOR = "user-1";
const GROUP_ID = "g1";
const DATA = { name: "  New Name  ", category: "travel" };

describe("updateGroup", () => {
  it("calls groupRepo.update with trimmed name on happy path", async () => {
    const { layer, group, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(group.update).mockResolvedValue(undefined);

    const result = await Effect.runPromise(
      updateGroup(GROUP_ID, DATA, ACTOR).pipe(Effect.provide(layer)),
    );

    expect(result).toEqual({ updated: true });
    expect(group.update).toHaveBeenCalledWith(GROUP_ID, { name: "New Name", category: "travel" });
  });

  it("fails with NotMember when verifyActiveMembership returns null", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(
      Effect.runPromise(updateGroup(GROUP_ID, DATA, ACTOR).pipe(Effect.provide(layer))),
    ).rejects.toBeInstanceOf(NotMember);
  });

  it("fails with NotAdmin when member role is not admin", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    await expect(
      Effect.runPromise(updateGroup(GROUP_ID, DATA, ACTOR).pipe(Effect.provide(layer))),
    ).rejects.toBeInstanceOf(NotAdmin);
  });

  it("fails with InternalError when memberRepo throws", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockRejectedValue(new Error("db down"));

    await expect(
      Effect.runPromise(updateGroup(GROUP_ID, DATA, ACTOR).pipe(Effect.provide(layer))),
    ).rejects.toBeInstanceOf(InternalError);
  });

  it("fails with InternalError when groupRepo.update throws", async () => {
    const { layer, group, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(group.update).mockRejectedValue(new Error("write failed"));

    await expect(
      Effect.runPromise(updateGroup(GROUP_ID, DATA, ACTOR).pipe(Effect.provide(layer))),
    ).rejects.toBeInstanceOf(InternalError);
  });
});
