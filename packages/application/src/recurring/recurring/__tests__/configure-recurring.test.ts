import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import {
  createRecurringConfig,
  updateRecurringConfig,
  toggleRecurringConfig,
  getRecurringConfigs,
} from "../index";
import { MemberRepo, GroupRepo, RecurringConfigRepo, BillingPeriodRepo } from "../../../services";
import {
  mockBillingPeriodRepo,
  mockGroupRepo,
  mockMemberRepo,
  mockRecurringConfigRepo,
} from "../../../__tests__/mocks/repos";
import { makeBillingPeriod, makeGroup, makeRecurringConfig } from "@rakoi/domain/testing";
import type { BillingPeriod, RecurringConfig } from "@rakoi/domain/types";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

type ThreeRepoLayer = Layer.Layer<MemberRepo | GroupRepo | RecurringConfigRepo>;
type TwoRepoLayer = Layer.Layer<MemberRepo | RecurringConfigRepo | BillingPeriodRepo>;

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
  periodRepo: ReturnType<typeof mockBillingPeriodRepo>;
} {
  const memberRepo = overrides.memberRepo ?? mockMemberRepo();
  const configRepo = overrides.configRepo ?? mockRecurringConfigRepo();
  const periodRepo = mockBillingPeriodRepo();
  vi.mocked(periodRepo.findLatestByConfigId).mockResolvedValue(null);
  return {
    layer: Layer.mergeAll(
      Layer.succeed(MemberRepo, memberRepo),
      Layer.succeed(RecurringConfigRepo, configRepo),
      Layer.succeed(BillingPeriodRepo, periodRepo),
    ),
    memberRepo,
    configRepo,
    periodRepo,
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

  it.each([
    ["2027-03-20", "2027-04-01"],
    ["2027-03-01", "2027-03-01"],
    ["2026-01-15", "2027-03-01"],
  ])("schedules a config starting %s for %s", async (startDate, first) => {
    const { layer, configRepo } = setupCreate();

    await Effect.runPromise(
      createRecurringConfig(
        { ...validCreateInput, startDate },
        "actor1",
        new Date("2027-03-01T15:00:00.000Z"),
      ).pipe(Effect.provide(layer)),
    );

    expect(configRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ nextDueDate: day(first) }),
    );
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
    const { layer, memberRepo, configRepo, periodRepo } = makeTwoRepoLayer();

    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(configRepo.findById).mockResolvedValue(
      makeRecurringConfig({ id: "rc1", groupId: "g1" }),
    );
    vi.mocked(configRepo.update).mockResolvedValue(undefined);

    return { layer, memberRepo, configRepo, periodRepo };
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

  const today = new Date("2027-03-10T15:00:00.000Z");
  const monthly = makeRecurringConfig({
    id: "rc1",
    groupId: "g1",
    billingDay: 5,
    startDate: day("2027-01-05"),
    nextDueDate: day("2027-04-05"),
  });

  const update = async (
    updates: Record<string, unknown>,
    stored = monthly,
    latest: BillingPeriod | null = null,
  ) => {
    const repos = setupUpdate();
    vi.mocked(repos.periodRepo.findLatestByConfigId).mockResolvedValue(latest);
    vi.mocked(repos.configRepo.findById).mockResolvedValue(stored);
    await Effect.runPromise(
      updateRecurringConfig({ configId: "rc1", groupId: "g1", updates }, "actor1", today).pipe(
        Effect.provide(repos.layer),
      ),
    );
    return vi.mocked(repos.configRepo.update).mock.calls[0]![1];
  };

  it.each([
    ["billing day", { billingDay: 20 }, "2027-03-20"],
    ["frequency", { frequency: "weekly" }, "2027-03-16"],
    ["start date", { startDate: "2027-06-01" }, "2027-06-05"],
  ])("recomputes the next due date when the %s changes", async (_name, updates, expected) => {
    expect((await update(updates)).nextDueDate).toEqual(day(expected));
  });

  it("does not move the next due date when the schedule stays the same", async () => {
    const written = await update({ billingDay: 5, frequency: "monthly", startDate: "2027-01-05" });

    expect(written).not.toHaveProperty("nextDueDate");
    expect(written.startDate).toEqual(day("2027-01-05"));
  });

  it("does not schedule a paused config", async () => {
    const written = await update(
      { billingDay: 20 },
      { ...monthly, isActive: false, nextDueDate: null },
    );

    expect(written).not.toHaveProperty("nextDueDate");
  });

  it("does not go back into a cycle that was already created ahead", async () => {
    const ahead = makeBillingPeriod({
      periodStart: day("2027-04-05"),
      periodEnd: day("2027-05-05"),
    });

    const written = await update({ billingDay: 20 }, monthly, ahead);

    expect(written.nextDueDate).toEqual(day("2027-05-20"));
  });

  it("leaves a config the daily job has not seen for the job to schedule", async () => {
    const written = await update({ billingDay: 20 }, { ...monthly, nextDueDate: null });

    expect(written).not.toHaveProperty("nextDueDate");
  });

  it("stores the member list the way it is read back", async () => {
    expect((await update({ memberIds: ["m1"] })).memberIds).toBe('["m1"]');
  });
});

// ─── toggleRecurringConfig ───────────────────────────────────────────────────

describe("toggleRecurringConfig", () => {
  function setupToggle() {
    const { layer, memberRepo, configRepo, periodRepo } = makeTwoRepoLayer();

    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(configRepo.findById).mockResolvedValue(
      makeRecurringConfig({ id: "rc1", groupId: "g1" }),
    );
    vi.mocked(configRepo.setActive).mockResolvedValue(undefined);

    return { layer, memberRepo, configRepo, periodRepo };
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

  const today = new Date("2027-03-10T15:00:00.000Z");
  const paused = (overrides: Partial<RecurringConfig> = {}) =>
    makeRecurringConfig({
      id: "rc1",
      groupId: "g1",
      isActive: false,
      startDate: day("2027-01-05"),
      billingDay: 5,
      ...overrides,
    });
  const toggle = (layer: TwoRepoLayer, active: boolean) =>
    Effect.runPromise(
      toggleRecurringConfig({ configId: "rc1", groupId: "g1", active }, "actor1", today).pipe(
        Effect.provide(layer),
      ),
    );

  it("resumes from today on and never charges the paused time", async () => {
    const { layer, configRepo } = setupToggle();
    vi.mocked(configRepo.findById).mockResolvedValue(paused());

    const result = await toggle(layer, true);

    expect(result).toEqual({ active: true });
    expect(configRepo.setActive).toHaveBeenCalledWith("rc1", true, day("2027-04-05"));
  });

  it("does not resume into a cycle that was already created", async () => {
    const { layer, configRepo, periodRepo } = setupToggle();
    vi.mocked(configRepo.findById).mockResolvedValue(paused());
    vi.mocked(periodRepo.findLatestByConfigId).mockResolvedValue(
      makeBillingPeriod({ periodStart: day("2027-04-05"), periodEnd: day("2027-05-05") }),
    );

    await toggle(layer, true);

    expect(configRepo.setActive).toHaveBeenCalledWith("rc1", true, day("2027-05-05"));
  });

  it("writes nothing when resuming something that is not paused", async () => {
    const { layer, configRepo } = setupToggle();
    vi.mocked(configRepo.findById).mockResolvedValue(
      paused({ isActive: true, nextDueDate: day("2027-03-05") }),
    );

    await toggle(layer, true);

    expect(configRepo.setActive).not.toHaveBeenCalled();
  });

  it("clears the next due date when pausing", async () => {
    const { layer, configRepo } = setupToggle();

    const result = await toggle(layer, false);

    expect(result).toEqual({ active: false });
    expect(configRepo.setActive).toHaveBeenCalledWith("rc1", false, null);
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
