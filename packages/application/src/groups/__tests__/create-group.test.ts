import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createGroup } from "../create-group";
import { GroupRepo, MemberRepo, GroupInviteRepo } from "../../services";
import { mockGroupRepo, mockMemberRepo, mockInviteRepo } from "../../__tests__/mocks/repos";
import { makeGroup } from "@rakoi/domain/testing";
import { InternalError } from "../../errors";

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

const USER = { id: "user-1", name: "Alice" };

describe("createGroup", () => {
  it("creates the group and adds the creator as admin", async () => {
    const created = makeGroup({ name: "Viaje Cusco", currencyCode: "PEN" });
    const { layer, group, member, invite } = makeLayer();

    vi.mocked(group.create).mockResolvedValue(created);
    vi.mocked(member.addMember).mockResolvedValue(undefined as never);
    vi.mocked(invite.create).mockResolvedValue({} as never);

    const result = await Effect.runPromise(
      createGroup({ name: "  Viaje Cusco  ", description: "  trip  " }, USER.id, USER.name).pipe(
        Effect.provide(layer),
      ),
    );

    expect(result).toEqual(created);
    expect(group.create).toHaveBeenCalledWith({
      name: "Viaje Cusco",
      description: "trip",
      currencyCode: "PEN",
      createdById: "user-1",
    });
    expect(member.addMember).toHaveBeenCalledWith(created.id, "user-1", "Alice", "admin");
  });

  it("creates invite with generated code after group creation", async () => {
    const created = makeGroup({ name: "Test" });
    const { layer, group, member, invite } = makeLayer();

    vi.mocked(group.create).mockResolvedValue(created);
    vi.mocked(member.addMember).mockResolvedValue(undefined as never);
    vi.mocked(invite.create).mockResolvedValue({} as never);

    await Effect.runPromise(
      createGroup({ name: "Test" }, USER.id, USER.name).pipe(Effect.provide(layer)),
    );

    expect(invite.create).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: created.id, createdBy: "user-1" }),
    );
  });

  it("defaults currencyCode to PEN when not provided", async () => {
    const { layer, group, member, invite } = makeLayer();
    vi.mocked(group.create).mockResolvedValue(makeGroup());
    vi.mocked(member.addMember).mockResolvedValue(undefined as never);
    vi.mocked(invite.create).mockResolvedValue({} as never);

    await Effect.runPromise(createGroup({ name: "X" }, "u", "n").pipe(Effect.provide(layer)));

    expect(vi.mocked(group.create).mock.calls[0]![0]!.currencyCode).toBe("PEN");
  });

  it("fails with InternalError when groupRepo throws", async () => {
    const { layer, group } = makeLayer();
    vi.mocked(group.create).mockRejectedValue(new Error("db down"));

    await expect(
      Effect.runPromise(createGroup({ name: "X" }, "u", "n").pipe(Effect.provide(layer))),
    ).rejects.toBeInstanceOf(InternalError);
  });
});
