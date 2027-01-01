import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../env", () => ({ env: { DATABASE_URL: "postgresql://fake" } }));
vi.mock("@rakoi/infra-db/client", () => ({ createDatabaseClient: vi.fn(() => ({})) }));

const memberRepo = { verifyActiveMembership: vi.fn(), getActiveMembers: vi.fn() };
const groupRepo = { findById: vi.fn() };
const configRepo = { findById: vi.fn() };
const periodRepo = { findLatestByConfigId: vi.fn() };
const cycleRepo = { createCycle: vi.fn() };

vi.mock("@rakoi/infra-db/layers", async () => {
  const { Layer } = await import("effect");
  const services = await import("@rakoi/application/services");
  return {
    MemberRepoLive: () => Layer.succeed(services.MemberRepo, memberRepo as never),
    GroupRepoLive: () => Layer.succeed(services.GroupRepo, groupRepo as never),
    RecurringConfigRepoLive: () => Layer.succeed(services.RecurringConfigRepo, configRepo as never),
    BillingPeriodRepoLive: () => Layer.succeed(services.BillingPeriodRepo, periodRepo as never),
    RecurringCycleRepoLive: () => Layer.succeed(services.RecurringCycleRepo, cycleRepo as never),
  };
});

vi.mock("../../../middleware/auth", () => ({
  authMiddleware: {
    "~orpc": { middlewares: [], inputValidationIndex: 0, outputValidationIndex: 0 },
  },
}));

const { recurringRouter } = await import("../recurring.router");

type Handler = { "~orpc": { handler: (opts: unknown) => Promise<unknown> } };
const generate = () =>
  (recurringRouter.generateBillingPeriod as unknown as Handler)["~orpc"].handler({
    input: { groupId: "g1", configId: "c1" },
    context: { user: { id: "u1", name: "Ana" } },
  });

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
  isActive: true,
  startDate: new Date("2026-01-01T00:00:00.000Z"),
  nextDueDate: new Date("2099-02-01T00:00:00.000Z"),
};

describe("recurringRouter generateBillingPeriod", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    memberRepo.verifyActiveMembership.mockResolvedValue({ id: "m1", role: "admin" });
    memberRepo.getActiveMembers.mockResolvedValue([
      { memberId: "m1", userId: "u1", displayName: "Ana", isOffline: false },
    ]);
    groupRepo.findById.mockResolvedValue({ id: "g1", name: "Depa", currencyCode: "PEN" });
    configRepo.findById.mockResolvedValue(rent);
    periodRepo.findLatestByConfigId.mockResolvedValue(null);
    cycleRepo.createCycle.mockResolvedValue({
      status: "created",
      billingPeriod: { id: "bp1" },
      expense: { id: "e1" },
    });
  });

  it("returns the period and the expense", async () => {
    expect(await generate()).toEqual({
      data: { billingPeriod: { id: "bp1" }, expense: { id: "e1" } },
      error: null,
    });
  });

  it("answers FORBIDDEN to a member who is not an admin", async () => {
    memberRepo.verifyActiveMembership.mockResolvedValue({ id: "m1", role: "member" });

    await expect(generate()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(cycleRepo.createCycle).not.toHaveBeenCalled();
  });

  it("answers CONFLICT when the next cycle was already created ahead", async () => {
    periodRepo.findLatestByConfigId.mockResolvedValue({
      periodStart: new Date("2099-01-01T00:00:00.000Z"),
      periodEnd: new Date("2099-02-01T00:00:00.000Z"),
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    await expect(generate()).rejects.toMatchObject({
      code: "CONFLICT",
      message: "The next one has already been created ahead of its date",
      data: { reason: "ahead", periodStart: "2099-01-01T00:00:00.000Z" },
    });
  });

  it("answers BAD_REQUEST with the reason when the cycle cannot be created", async () => {
    memberRepo.getActiveMembers.mockResolvedValue([]);

    await expect(generate()).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "The payer is no longer in the group",
      data: { reason: "payer_left" },
    });
  });
});
