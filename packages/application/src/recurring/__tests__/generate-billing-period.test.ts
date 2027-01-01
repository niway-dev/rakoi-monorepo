import { describe, it, expect, vi } from "vitest";
import { Effect } from "effect";
import { makeBillingPeriod, makeMember } from "@rakoi/domain/testing";
import { generateBillingPeriod } from "../generate-billing-period";
import { ana, beto, caro, config, day, group, setup } from "./fixtures";

const NOW = new Date("2027-01-15T15:00:00.000Z");

const generate = (repos: ReturnType<typeof setup>, now = NOW, actorId = "u-beto") =>
  generateBillingPeriod("c1", "g1", actorId, now).pipe(Effect.provide(repos.layer));

const run = (repos: ReturnType<typeof setup>, now?: Date, actorId?: string) =>
  Effect.runPromise(generate(repos, now, actorId));

const fail = (repos: ReturnType<typeof setup>, now?: Date) =>
  Effect.runPromise(generate(repos, now).pipe(Effect.flip));

describe("generateBillingPeriod", () => {
  it("creates the next cycle early, dated on its due date", async () => {
    const repos = setup();

    const result = await run(repos);

    expect(result.billingPeriod.id).toBe("bp-1");
    expect(result.expense.id).toBe("exp-1");
    expect(repos.written()).toMatchObject([
      {
        configId: "c1",
        groupId: "g1",
        expectedNextDueDate: day("2027-02-01"),
        nextDueDate: day("2027-03-01"),
        periodStart: day("2027-02-01"),
        periodEnd: day("2027-03-01"),
        createdAt: NOW,
      },
    ]);
  });

  it("splits the amount and charges everyone but the payer", async () => {
    const repos = setup();

    await run(repos);

    const [cycle] = repos.written();
    expect(cycle!.expense).toMatchObject({
      amount: 900,
      currencyCode: "USD",
      splitType: "even",
      createdById: "u-beto",
      payers: [{ memberId: "m-ana", amount: 900 }],
      splits: [
        { memberId: "m-ana", amount: 300 },
        { memberId: "m-beto", amount: 300 },
        { memberId: "m-caro", amount: 300 },
      ],
    });
    expect(cycle!.expense.description).toMatch(/^Rent — 1 feb.* - 1 mar/);
    expect(cycle!.settlements).toEqual([
      { debtorId: "m-beto", creditorId: "m-ana", amount: 300 },
      { debtorId: "m-caro", creditorId: "m-ana", amount: 300 },
    ]);
  });

  it("notifies those who have an account, except whoever pressed the button", async () => {
    const repos = setup();

    await run(repos);

    const [cycle] = repos.written();
    expect(cycle!.notifications).toEqual([
      {
        userId: "u-ana",
        type: "expense_added",
        title: "Rent — US$9.00",
        body: "New billing period in Depa",
        data: { group_id: "g1", config_id: "c1" },
      },
    ]);
  });

  it("uses a custom split as it was saved", async () => {
    const repos = setup();
    vi.mocked(repos.configRepo.findById).mockResolvedValue(
      config({
        splitMode: "custom",
        memberIds: JSON.stringify(["m-ana", "m-beto"]),
        customSplits: JSON.stringify({ "m-ana": 600, "m-beto": 300 }),
      }),
    );

    await run(repos);

    const [cycle] = repos.written();
    expect(cycle!.expense.splitType).toBe("amounts");
    expect(cycle!.expense.splits).toEqual([
      { memberId: "m-ana", amount: 600 },
      { memberId: "m-beto", amount: 300 },
    ]);
  });

  it("dates a config that was never scheduled on its first due date from today", async () => {
    const repos = setup();
    vi.mocked(repos.configRepo.findById).mockResolvedValue(config({ nextDueDate: null }));

    await run(repos);

    expect(repos.written()).toMatchObject([
      {
        expectedNextDueDate: null,
        periodStart: day("2027-02-01"),
        nextDueDate: day("2027-03-01"),
      },
    ]);
  });

  it("refuses a second cycle ahead of time", async () => {
    const repos = setup();
    vi.mocked(repos.periodRepo.findLatestByConfigId).mockResolvedValue(
      makeBillingPeriod({
        recurringConfigId: "c1",
        periodStart: day("2027-02-01"),
        createdAt: new Date("2027-01-10T12:00:00Z"),
      }),
    );

    const error = await fail(repos);

    expect(error).toMatchObject({
      _tag: "CycleAlreadyCreated",
      reason: "ahead",
      periodStart: day("2027-02-01"),
    });
    expect(repos.written()).toEqual([]);
  });

  it("refuses a second cycle on the same day when the first one was due", async () => {
    // 19:00 in Lima on the 31st: already the 1st in UTC, before the daily job.
    const repos = setup();
    vi.mocked(repos.periodRepo.findLatestByConfigId).mockResolvedValue(
      makeBillingPeriod({
        recurringConfigId: "c1",
        periodStart: day("2027-02-01"),
        createdAt: new Date("2027-02-01T00:00:00Z"),
      }),
    );

    const error = await fail(repos, new Date("2027-02-01T00:00:05Z"));

    expect(error).toMatchObject({ _tag: "CycleAlreadyCreated", reason: "today" });
    expect(repos.written()).toEqual([]);
  });

  it("reports a cycle that someone else wrote first", async () => {
    const repos = setup();
    vi.mocked(repos.cycleRepo.createCycle).mockResolvedValue({ status: "already_created" });

    expect(await fail(repos)).toMatchObject({ _tag: "CycleAlreadyCreated", reason: "today" });
  });

  it("reads again and uses the new date when the schedule changed under it", async () => {
    const repos = setup();
    vi.mocked(repos.configRepo.findById)
      .mockResolvedValueOnce(config())
      .mockResolvedValue(config({ billingDay: 10, nextDueDate: day("2027-02-10") }));
    vi.mocked(repos.cycleRepo.createCycle).mockResolvedValueOnce({ status: "stale" });

    await run(repos);

    expect(repos.written().map((c) => c.periodStart)).toEqual([
      day("2027-02-01"),
      day("2027-02-10"),
    ]);
  });

  it("says it is inactive when it was paused under it", async () => {
    const repos = setup();
    vi.mocked(repos.configRepo.findById)
      .mockResolvedValueOnce(config())
      .mockResolvedValue(config({ isActive: false }));
    vi.mocked(repos.cycleRepo.createCycle).mockResolvedValue({ status: "stale" });

    expect(await fail(repos)).toMatchObject({ _tag: "ConfigInactive" });
  });

  it("gives up when it keeps changing", async () => {
    const repos = setup();
    vi.mocked(repos.cycleRepo.createCycle).mockResolvedValue({ status: "stale" });

    expect(await fail(repos)).toMatchObject({ _tag: "InternalError" });
    expect(repos.written()).toHaveLength(2);
  });

  it.each([
    ["payer_left", config({ payerId: "m-gone" })],
    ["no_participants", config({ memberIds: JSON.stringify(["m-gone"]) })],
    [
      "split_mismatch",
      config({
        splitMode: "custom",
        memberIds: JSON.stringify(["m-ana", "m-gone"]),
        customSplits: JSON.stringify({ "m-ana": 600, "m-gone": 300 }),
      }),
    ],
    ["split_mismatch", config({ splitMode: "custom", customSplits: "not json" })],
    ["split_mismatch", config({ splitMode: "custom", customSplits: "null" })],
    // One cent short, below zero, and text instead of numbers.
    ...[{ "m-ana": 450, "m-beto": 449 }, { "m-ana": -100, "m-beto": 1000 }, { "m-ana": "900" }].map(
      (split) =>
        [
          "split_mismatch",
          config({ splitMode: "custom", customSplits: JSON.stringify(split) }),
        ] as const,
    ),
    ["invalid_schedule", config({ frequency: "daily" })],
  ] as const)("creates nothing and does not pause when %s", async (reason, broken) => {
    const repos = setup();
    vi.mocked(repos.configRepo.findById).mockResolvedValue(broken);

    expect(await fail(repos)).toMatchObject({ _tag: "CycleNotPossible", reason });
    expect(repos.written()).toEqual([]);
    expect(repos.configRepo.pause).not.toHaveBeenCalled();
  });

  it("fails with NotMember when actor is not in group", async () => {
    const repos = setup();
    vi.mocked(repos.memberRepo.verifyActiveMembership).mockResolvedValue(null);

    expect(await fail(repos)).toMatchObject({ _tag: "NotMember" });
  });

  it("is for admins only", async () => {
    const repos = setup();
    vi.mocked(repos.memberRepo.verifyActiveMembership).mockResolvedValue(
      makeMember({ id: beto.memberId, groupId: "g1", userId: beto.userId, role: "member" }),
    );

    expect(await fail(repos)).toMatchObject({ _tag: "NotAdmin" });
    expect(repos.written()).toEqual([]);
  });

  it("fails with ConfigNotFound when config belongs to different group", async () => {
    const repos = setup();
    vi.mocked(repos.configRepo.findById).mockResolvedValue(config({ groupId: "other" }));

    expect(await fail(repos)).toMatchObject({ _tag: "ConfigNotFound" });
  });

  it("fails with ConfigInactive when config.isActive is false", async () => {
    const repos = setup();
    vi.mocked(repos.configRepo.findById).mockResolvedValue(config({ isActive: false }));

    expect(await fail(repos)).toMatchObject({ _tag: "ConfigInactive" });
  });

  it("notifies the payer even when the payer is not one of those splitting", async () => {
    const repos = setup();
    vi.mocked(repos.memberRepo.verifyActiveMembership).mockResolvedValue(
      makeMember({ id: caro.memberId, groupId: "g1", userId: "u-other", role: "admin" }),
    );
    vi.mocked(repos.configRepo.findById).mockResolvedValue(
      config({ memberIds: JSON.stringify([beto.memberId]) }),
    );

    await run(repos, NOW, "u-other");

    expect(repos.written()[0]!.notifications.map((n) => n.userId)).toEqual([
      ana.userId,
      beto.userId,
    ]);
  });

  it("words the billing notification with the currency's own decimals", async () => {
    const repos = setup();
    vi.mocked(repos.groupRepo.findById).mockResolvedValue({ ...group, currencyCode: "JPY" });

    await run(repos);

    expect(repos.written()[0]!.notifications[0]!.title).toBe("Rent — ¥900");
  });
});
