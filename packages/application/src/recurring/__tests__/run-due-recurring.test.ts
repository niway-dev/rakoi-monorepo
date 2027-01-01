import { describe, it, expect, vi } from "vitest";
import { Effect } from "effect";
import type { RecurringConfig } from "@rakoi/domain/types";
import { runDueRecurring } from "../run-due-recurring";
import { beto, caro, config, day, setup } from "./fixtures";

const NOW = new Date("2027-02-01T09:00:00.000Z");

function due(configs: RecurringConfig[], { groupArchived = false } = {}) {
  const repos = setup();
  vi.mocked(repos.configRepo.findDue).mockResolvedValue(
    configs.map((c) => ({ config: c, groupArchived })),
  );
  return repos;
}

const run = (repos: ReturnType<typeof setup>, now = NOW) =>
  Effect.runPromise(runDueRecurring(now).pipe(Effect.provide(repos.layer)));

describe("runDueRecurring", () => {
  it("asks for what is due on today's UTC day", async () => {
    const repos = due([]);

    await run(repos);

    expect(repos.configRepo.findDue).toHaveBeenCalledWith(day("2027-02-01"));
  });

  it("creates today's cycle in the name of the payer", async () => {
    const repos = due([config()]);

    const summary = await run(repos);

    expect(summary).toEqual({ created: 1, paused: [], failed: [] });
    expect(repos.written()).toMatchObject([
      {
        expectedNextDueDate: day("2027-02-01"),
        periodStart: day("2027-02-01"),
        nextDueDate: day("2027-03-01"),
        expense: { createdById: "u-ana" },
      },
    ]);
  });

  it("notifies everyone taking part who has an account, the payer included", async () => {
    const repos = due([config()]);

    await run(repos);

    expect(repos.written()[0]!.notifications.map((n) => n.userId)).toEqual(["u-ana", "u-beto"]);
  });

  it("names the group's creator when the payer has no account", async () => {
    const repos = due([config({ payerId: caro.memberId })]);

    await run(repos);

    expect(repos.written()[0]!.expense.createdById).toBe("u-founder");
  });

  it("catches up on every missed cycle, each dated on its own due date", async () => {
    const repos = due([config({ nextDueDate: day("2026-12-01") })]);

    const summary = await run(repos);

    expect(summary.created).toBe(3);
    expect(repos.written().map((c) => [c.expectedNextDueDate, c.periodStart])).toEqual([
      [day("2026-12-01"), day("2026-12-01")],
      [day("2027-01-01"), day("2027-01-01")],
      [day("2027-02-01"), day("2027-02-01")],
    ]);
  });

  it("only schedules a config it has never seen, and creates nothing", async () => {
    const repos = due([config({ nextDueDate: null, startDate: day("2026-01-01") })]);

    const summary = await run(repos);

    expect(summary.created).toBe(0);
    expect(repos.written()).toEqual([]);
    // Today is a due date, and it still waits for the next one.
    expect(repos.configRepo.advance).toHaveBeenCalledWith("c1", null, day("2027-03-01"));
  });

  it("moves an archived group forward without charging it", async () => {
    const repos = due([config({ nextDueDate: day("2026-12-01") })], { groupArchived: true });

    await run(repos);

    expect(repos.written()).toEqual([]);
    expect(repos.configRepo.advance).toHaveBeenCalledWith(
      "c1",
      day("2026-12-01"),
      day("2027-03-01"),
    );
  });

  it("moves past a cycle that already exists and goes on", async () => {
    const repos = due([config({ nextDueDate: day("2027-01-01") })]);
    vi.mocked(repos.cycleRepo.createCycle).mockResolvedValueOnce({ status: "already_created" });

    const summary = await run(repos);

    expect(repos.configRepo.advance).toHaveBeenCalledWith(
      "c1",
      day("2027-01-01"),
      day("2027-02-01"),
    );
    expect(repos.written()).toHaveLength(2);
    expect(summary.created).toBe(1);
  });

  it("leaves a config alone when it changed under the job", async () => {
    const repos = due([config({ nextDueDate: day("2027-01-01") })]);
    vi.mocked(repos.cycleRepo.createCycle).mockResolvedValue({ status: "stale" });

    const summary = await run(repos);

    expect(repos.written()).toHaveLength(1);
    expect(repos.configRepo.advance).not.toHaveBeenCalled();
    expect(summary).toEqual({ created: 0, paused: [], failed: [] });
  });

  it("pauses a config that can no longer be created and carries on", async () => {
    const repos = due([config({ id: "broken", payerId: "m-gone" }), config({ id: "fine" })]);

    const summary = await run(repos);

    expect(repos.configRepo.pause).toHaveBeenCalledWith("broken", day("2027-02-01"));
    expect(summary.paused).toEqual([{ configId: "broken", reason: "payer_left" }]);
    expect(repos.written().map((c) => c.configId)).toEqual(["fine"]);
  });

  it("pauses a config with a schedule it cannot read", async () => {
    const repos = due([config({ frequency: "daily", nextDueDate: null })]);

    const summary = await run(repos);

    expect(repos.configRepo.pause).toHaveBeenCalledWith("c1", null);
    expect(summary.paused).toEqual([{ configId: "c1", reason: "invalid_schedule" }]);
  });

  it("leaves a config for the next run after a database error and carries on", async () => {
    const repos = due([config({ id: "unlucky" }), config({ id: "fine" })]);
    const down = new Error("connection reset");
    vi.mocked(repos.cycleRepo.createCycle).mockRejectedValueOnce(down);

    const summary = await run(repos);

    expect(summary.failed).toEqual([{ configId: "unlucky", error: down }]);
    expect(summary.created).toBe(1);
    expect(repos.configRepo.pause).not.toHaveBeenCalled();
    expect(repos.configRepo.advance).not.toHaveBeenCalled();
  });

  it("skips a group that disappeared", async () => {
    const repos = due([config()]);
    vi.mocked(repos.groupRepo.findById).mockResolvedValue(null);

    await run(repos);

    expect(repos.written()).toEqual([]);
    expect(repos.configRepo.pause).not.toHaveBeenCalled();
  });

  it("does not pause when reading the members fails", async () => {
    const repos = due([config()]);
    vi.mocked(repos.memberRepo.getActiveMembers).mockRejectedValue(new Error("timeout"));

    const summary = await run(repos);

    expect(summary.failed).toHaveLength(1);
    expect(repos.configRepo.pause).not.toHaveBeenCalled();
  });

  it("fails as a whole when the due configs cannot be listed", async () => {
    const repos = setup();
    vi.mocked(repos.configRepo.findDue).mockRejectedValue(new Error("down"));

    const error = await Effect.runPromise(
      runDueRecurring(NOW).pipe(Effect.provide(repos.layer), Effect.flip),
    );

    expect(error._tag).toBe("InternalError");
  });

  it("includes members with an account only", async () => {
    const repos = due([config({ memberIds: JSON.stringify([beto.memberId, caro.memberId]) })]);

    await run(repos);

    expect(repos.written()[0]!.notifications.map((n) => n.userId)).toEqual(["u-ana", "u-beto"]);
  });
});
