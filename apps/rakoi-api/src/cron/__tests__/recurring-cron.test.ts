import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../env", () => ({ env: { DATABASE_URL: "postgresql://fake" } }));
vi.mock("@rakoi/infra-db/client", () => ({ createDatabaseClient: vi.fn(() => ({})) }));

const configRepo = { findDue: vi.fn(), advance: vi.fn(), pause: vi.fn() };
const groupRepo = { findById: vi.fn() };
const memberRepo = { getActiveMembers: vi.fn() };
const cycleRepo = { createCycle: vi.fn() };

vi.mock("@rakoi/infra-db/layers", async () => {
  const { Layer } = await import("effect");
  const { MemberRepo, GroupRepo, RecurringConfigRepo, RecurringCycleRepo } =
    await import("@rakoi/application/services");
  return {
    MemberRepoLive: () => Layer.succeed(MemberRepo, memberRepo as never),
    GroupRepoLive: () => Layer.succeed(GroupRepo, groupRepo as never),
    RecurringConfigRepoLive: () => Layer.succeed(RecurringConfigRepo, configRepo as never),
    RecurringCycleRepoLive: () => Layer.succeed(RecurringCycleRepo, cycleRepo as never),
  };
});

const { handleRecurringSchedule } = await import("../recurring-cron");

const NOW = new Date("2027-02-01T09:00:00.000Z");
const rent = {
  id: "c1",
  groupId: "g1",
  name: "Rent",
  amount: 900,
  frequency: "monthly",
  billingDay: 1,
  splitMode: "even",
  customSplits: null,
  payerId: "m1",
  memberIds: null,
  startDate: new Date("2027-01-01T00:00:00.000Z"),
  nextDueDate: new Date("2027-02-01T00:00:00.000Z"),
};

const logged = () => vi.mocked(console.error).mock.calls.map(([line]) => JSON.parse(String(line)));

describe("handleRecurringSchedule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    configRepo.findDue.mockResolvedValue([{ config: rent, groupArchived: false }]);
    groupRepo.findById.mockResolvedValue({
      id: "g1",
      name: "Depa",
      currencyCode: "PEN",
      createdById: "u1",
    });
    memberRepo.getActiveMembers.mockResolvedValue([
      { memberId: "m1", userId: "u1", displayName: "Ana", isOffline: false },
    ]);
    cycleRepo.createCycle.mockResolvedValue({ status: "created" });
  });

  it("writes the due cycles", async () => {
    await handleRecurringSchedule(NOW);

    expect(cycleRepo.createCycle).toHaveBeenCalledOnce();
    expect(logged()).toEqual([]);
  });

  it("logs the configs it paused", async () => {
    memberRepo.getActiveMembers.mockResolvedValue([]);

    await handleRecurringSchedule(NOW);

    expect(logged()).toMatchObject([
      { fn: "cron:recurring", error: "paused: payer_left", configId: "c1" },
    ]);
  });

  it("logs the configs it could not write", async () => {
    cycleRepo.createCycle.mockRejectedValue(new Error("connection reset"));

    await handleRecurringSchedule(NOW);

    expect(logged()).toMatchObject([
      { fn: "cron:recurring", error: "connection reset", configId: "c1" },
    ]);
  });

  it("does not throw when the due configs cannot be listed", async () => {
    configRepo.findDue.mockRejectedValue(new Error("down"));

    await expect(handleRecurringSchedule(NOW)).resolves.toBeUndefined();
    expect(logged()).toMatchObject([{ fn: "cron:recurring" }]);
  });
});
