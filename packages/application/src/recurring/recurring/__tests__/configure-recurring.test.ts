import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import {
  createRecurringConfig,
  updateRecurringConfig,
  toggleRecurringConfig,
  getRecurringConfigs,
} from "../index";
import { MemberRepo, GroupRepo, RecurringConfigRepo } from "../../../services";
import {
  mockGroupRepo,
  mockMemberRepo,
  mockRecurringConfigRepo,
} from "../../../__tests__/mocks/repos";
import { makeGroup, makeRecurringConfig } from "@rakoi/domain/testing";
import type { RecurringConfig } from "@rakoi/domain/types";

// ─── Helpers ─────────────────────────────────────────────────────────────────

type ThreeRepoLayer = Layer.Layer<MemberRepo | GroupRepo | RecurringConfigRepo>;
type TwoRepoLayer = Layer.Layer<MemberRepo | RecurringConfigRepo>;

function makeThreeRepoLayer(
  overrides: Partial<{
    memberRepo: ReturnType<typeof mockMemberRepo>;
    groupRepo: ReturnType<typeof mockGroupRepo>;
    configRepo: ReturnType<typeof mockRecurringConfigRepo>;
  }> = {},
): {
  layer: ThreeRepoLayer;
  memberRepo: ReturnType<typeof mockMemberRepo>;
  groupRepo: ReturnType<typeof mockGroupRepo>;
  configRepo: ReturnType<typeof mockRecurringConfigRepo>;
} {
  const memberRepo = overrides.memberRepo ?? mockMemberRepo();
  const groupRepo = overrides.groupRepo ?? mockGroupRepo();
  const configRepo = overrides.configRepo ?? mockRecurringConfigRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(MemberRepo, memberRepo),
      Layer.succeed(GroupRepo, groupRepo),
      Layer.succeed(RecurringConfigRepo, configRepo),
    ),
    memberRepo,
    groupRepo,
    configRepo,
  };
}

function makeTwoRepoLayer(
  overrides: Partial<{
    memberRepo: ReturnType<typeof mockMemberRepo>;
    configRepo: ReturnType<typeof mockRecurringConfigRepo>;
  }> = {},
): {
  layer: TwoRepoLayer;
  memberRepo: ReturnType<typeof mockMemberRepo>;
  configRepo: ReturnType<typeof mockRecurringConfigRepo>;
} {
  const memberRepo = overrides.memberRepo ?? mockMemberRepo();
  const configRepo = overrides.configRepo ?? mockRecurringConfigRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(MemberRepo, memberRepo),
      Layer.succeed(RecurringConfigRepo, configRepo),
    ),
    memberRepo,
    configRepo,
  };
}

const validCreateInput = {
  groupId: "g1",
  name: "Rent",
  amount: 100000,
  frequency: "monthly",
  billingDay: 1,
  splitMode: "even",
  payerId: "payer1",
  startDate: "2025-01-01",
};

// ─── createRecurringConfig ───────────────────────────────────────────────────

describe("createRecurringConfig", () => {
  function setupCreate() {
    const { layer, memberRepo, groupRepo, configRepo } = makeThreeRepoLayer();
    const config = makeRecurringConfig({ id: "rc1", groupId: "g1" });

    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(memberRepo.getActiveMembers).mockResolvedValue([
      { memberId: "payer1", displayName: "Payer" } as never,
    ]);
    vi.mocked(groupRepo.findById).mockResolvedValue(makeGroup({ id: "g1", type: "standard" }));
    vi.mocked(groupRepo.update).mockResolvedValue(undefined);
    vi.mocked(configRepo.create).mockResolvedValue(config);

    return { layer, memberRepo, groupRepo, configRepo, config };
  }

  it("fails with NotMember when actor has no active membership", async () => {
    const { layer, memberRepo } = setupCreate();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(null);

    const result = await Effect.runPromise(
      createRecurringConfig(validCreateInput, "actor1").pipe(Effect.provide(layer), Effect.flip),
    );

    expect(result._tag).toBe("NotMember");
  });

  it("fails with NotAdmin when actor is a non-admin member", async () => {
    const { layer, memberRepo } = setupCreate();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    const result = await Effect.runPromise(
      createRecurringConfig(validCreateInput, "actor1").pipe(Effect.provide(layer), Effect.flip),
    );

    expect(result._tag).toBe("NotAdmin");
  });

  it("fails with PayerNotMember when payerId is not an active member", async () => {
    const { layer, memberRepo } = setupCreate();
    vi.mocked(memberRepo.getActiveMembers).mockResolvedValue([
      { memberId: "other", displayName: "Other" } as never,
    ]);

    const result = await Effect.runPromise(
      createRecurringConfig(validCreateInput, "actor1").pipe(Effect.provide(layer), Effect.flip),
    );

    expect(result._tag).toBe("PayerNotMember");
  });

  it("calls groupRepo.update to mark group as recurring when type is not already recurring", async () => {
    const { layer, groupRepo } = setupCreate();

    await Effect.runPromise(
      createRecurringConfig(validCreateInput, "actor1").pipe(Effect.provide(layer)),
    );

    expect(groupRepo.update).toHaveBeenCalledWith("g1", { type: "recurring" });
  });

  it("does NOT call groupRepo.update when group is already recurring", async () => {
    const { layer, groupRepo } = setupCreate();
    vi.mocked(groupRepo.findById).mockResolvedValue(makeGroup({ id: "g1", type: "recurring" }));

    await Effect.runPromise(
      createRecurringConfig(validCreateInput, "actor1").pipe(Effect.provide(layer)),
    );

    expect(groupRepo.update).not.toHaveBeenCalled();
  });

  it("JSON-stringifies memberIds when provided", async () => {
    const { layer, configRepo } = setupCreate();

    await Effect.runPromise(
      createRecurringConfig({ ...validCreateInput, memberIds: ["m1", "m2"] }, "actor1").pipe(
        Effect.provide(layer),
      ),
    );

    expect(configRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ memberIds: JSON.stringify(["m1", "m2"]) }),
    );
  });

  it("passes null memberIds when not provided", async () => {
    const { layer, configRepo } = setupCreate();

    await Effect.runPromise(
      createRecurringConfig(validCreateInput, "actor1").pipe(Effect.provide(layer)),
    );

    expect(configRepo.create).toHaveBeenCalledWith(expect.objectContaining({ memberIds: null }));
  });

  it("converts startDate string to a Date object", async () => {
    const { layer, configRepo } = setupCreate();

    await Effect.runPromise(
      createRecurringConfig(validCreateInput, "actor1").pipe(Effect.provide(layer)),
    );

    const call = vi.mocked(configRepo.create).mock.calls[0]![0]!;
    expect(call.startDate).toBeInstanceOf(Date);
  });

  it("returns the created config on success", async () => {
    const { layer } = setupCreate();

    const result = await Effect.runPromise(
      createRecurringConfig(validCreateInput, "actor1").pipe(Effect.provide(layer)),
    );

    expect(result.id).toBe("rc1");
  });
});

// ─── updateRecurringConfig ───────────────────────────────────────────────────

describe("updateRecurringConfig", () => {
  function setupUpdate() {
    const { layer, memberRepo, configRepo } = makeTwoRepoLayer();

    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(configRepo.findById).mockResolvedValue(
      makeRecurringConfig({ id: "rc1", groupId: "g1" }),
    );
    vi.mocked(configRepo.update).mockResolvedValue(undefined);

    return { layer, memberRepo, configRepo };
  }

  it("fails with NotMember when actor has no active membership", async () => {
    const { layer, memberRepo } = setupUpdate();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(null);

    const result = await Effect.runPromise(
      updateRecurringConfig({ configId: "rc1", groupId: "g1", updates: {} }, "actor1").pipe(
        Effect.provide(layer),
        Effect.flip,
      ),
    );

    expect(result._tag).toBe("NotMember");
  });

  it("fails with NotAdmin when actor is not an admin", async () => {
    const { layer, memberRepo } = setupUpdate();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    const result = await Effect.runPromise(
      updateRecurringConfig({ configId: "rc1", groupId: "g1", updates: {} }, "actor1").pipe(
        Effect.provide(layer),
        Effect.flip,
      ),
    );

    expect(result._tag).toBe("NotAdmin");
  });

  it("fails with ConfigNotFound when config does not exist", async () => {
    const { layer, configRepo } = setupUpdate();
    vi.mocked(configRepo.findById).mockResolvedValue(null);

    const result = await Effect.runPromise(
      updateRecurringConfig({ configId: "rc1", groupId: "g1", updates: {} }, "actor1").pipe(
        Effect.provide(layer),
        Effect.flip,
      ),
    );

    expect(result._tag).toBe("ConfigNotFound");
  });

  it("fails with ConfigNotFound when config belongs to a different group", async () => {
    const { layer, configRepo } = setupUpdate();
    vi.mocked(configRepo.findById).mockResolvedValue(
      makeRecurringConfig({ id: "rc1", groupId: "g99" }),
    );

    const result = await Effect.runPromise(
      updateRecurringConfig({ configId: "rc1", groupId: "g1", updates: {} }, "actor1").pipe(
        Effect.provide(layer),
        Effect.flip,
      ),
    );

    expect(result._tag).toBe("ConfigNotFound");
  });

  it("calls configRepo.update and returns { updated: true } on success", async () => {
    const { layer, configRepo } = setupUpdate();

    const result = await Effect.runPromise(
      updateRecurringConfig(
        { configId: "rc1", groupId: "g1", updates: { name: "New Name" } },
        "actor1",
      ).pipe(Effect.provide(layer)),
    );

    expect(result).toEqual({ updated: true });
    expect(configRepo.update).toHaveBeenCalledWith("rc1", { name: "New Name" });
  });
});

// ─── toggleRecurringConfig ───────────────────────────────────────────────────

describe("toggleRecurringConfig", () => {
  function setupToggle() {
    const { layer, memberRepo, configRepo } = makeTwoRepoLayer();

    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(configRepo.findById).mockResolvedValue(
      makeRecurringConfig({ id: "rc1", groupId: "g1" }),
    );
    vi.mocked(configRepo.setActive).mockResolvedValue(undefined);

    return { layer, memberRepo, configRepo };
  }

  it("fails with NotMember when actor has no active membership", async () => {
    const { layer, memberRepo } = setupToggle();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(null);

    const result = await Effect.runPromise(
      toggleRecurringConfig({ configId: "rc1", groupId: "g1", active: false }, "actor1").pipe(
        Effect.provide(layer),
        Effect.flip,
      ),
    );

    expect(result._tag).toBe("NotMember");
  });

  it("fails with NotAdmin when actor is not an admin", async () => {
    const { layer, memberRepo } = setupToggle();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    const result = await Effect.runPromise(
      toggleRecurringConfig({ configId: "rc1", groupId: "g1", active: true }, "actor1").pipe(
        Effect.provide(layer),
        Effect.flip,
      ),
    );

    expect(result._tag).toBe("NotAdmin");
  });

  it("fails with ConfigNotFound when config does not exist", async () => {
    const { layer, configRepo } = setupToggle();
    vi.mocked(configRepo.findById).mockResolvedValue(null);

    const result = await Effect.runPromise(
      toggleRecurringConfig({ configId: "rc1", groupId: "g1", active: false }, "actor1").pipe(
        Effect.provide(layer),
        Effect.flip,
      ),
    );

    expect(result._tag).toBe("ConfigNotFound");
    expect(configRepo.setActive).not.toHaveBeenCalled();
  });

  it("fails with ConfigNotFound when config belongs to a different group", async () => {
    const { layer, configRepo } = setupToggle();
    vi.mocked(configRepo.findById).mockResolvedValue(
      makeRecurringConfig({ id: "rc1", groupId: "g99" }),
    );

    const result = await Effect.runPromise(
      toggleRecurringConfig({ configId: "rc1", groupId: "g1", active: false }, "actor1").pipe(
        Effect.provide(layer),
        Effect.flip,
      ),
    );

    expect(result._tag).toBe("ConfigNotFound");
    expect(configRepo.setActive).not.toHaveBeenCalled();
  });

  it("calls configRepo.setActive(true) and returns { active: true }", async () => {
    const { layer, configRepo } = setupToggle();

    const result = await Effect.runPromise(
      toggleRecurringConfig({ configId: "rc1", groupId: "g1", active: true }, "actor1").pipe(
        Effect.provide(layer),
      ),
    );

    expect(result).toEqual({ active: true });
    expect(configRepo.setActive).toHaveBeenCalledWith("rc1", true);
  });

  it("calls configRepo.setActive(false) and returns { active: false }", async () => {
    const { layer, configRepo } = setupToggle();

    const result = await Effect.runPromise(
      toggleRecurringConfig({ configId: "rc1", groupId: "g1", active: false }, "actor1").pipe(
        Effect.provide(layer),
      ),
    );

    expect(result).toEqual({ active: false });
    expect(configRepo.setActive).toHaveBeenCalledWith("rc1", false);
  });
});

// ─── getRecurringConfigs ─────────────────────────────────────────────────────

describe("getRecurringConfigs", () => {
  function setupGet() {
    const { layer, memberRepo, configRepo } = makeTwoRepoLayer();

    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(configRepo.findByGroupId).mockResolvedValue([]);

    return { layer, memberRepo, configRepo };
  }

  it("fails with NotMember when actor has no active membership", async () => {
    const { layer, memberRepo } = setupGet();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(null);

    const result = await Effect.runPromise(
      getRecurringConfigs("g1", "actor1").pipe(Effect.provide(layer), Effect.flip),
    );

    expect(result._tag).toBe("NotMember");
  });

  it("returns all configs for the group on success", async () => {
    const { layer, configRepo } = setupGet();
    const configs: RecurringConfig[] = [
      makeRecurringConfig({ id: "rc1", groupId: "g1" }),
      makeRecurringConfig({ id: "rc2", groupId: "g1" }),
    ];
    vi.mocked(configRepo.findByGroupId).mockResolvedValue(configs);

    const result = await Effect.runPromise(
      getRecurringConfigs("g1", "actor1").pipe(Effect.provide(layer)),
    );

    expect(result).toHaveLength(2);
    expect(result[0]!.id).toBe("rc1");
  });

  it("calls verifyActiveMembership with the correct groupId and actorId", async () => {
    const { layer, memberRepo } = setupGet();

    await Effect.runPromise(getRecurringConfigs("g1", "actor1").pipe(Effect.provide(layer)));

    expect(memberRepo.verifyActiveMembership).toHaveBeenCalledWith("g1", "actor1");
  });
});
