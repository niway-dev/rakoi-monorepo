import { beforeEach, describe, expect, it, vi } from "vitest";
import app from "../index";
import { handleScheduled } from "../cron/billing-cron";
import { handleRecurringSchedule } from "../cron/recurring-cron";

vi.mock("../env", () => ({ env: { CORS_ORIGIN: ["https://rakoi.app"] } }));
vi.mock("../lib/auth", () => ({ auth: { handler: () => new Response("auth") } }));
vi.mock("../router", () => ({ appRouter: {} }));
vi.mock("../cron/billing-cron", () => ({ handleScheduled: vi.fn() }));
vi.mock("../cron/recurring-cron", () => ({ handleRecurringSchedule: vi.fn() }));

async function runDailyTrigger() {
  const waiting: Promise<unknown>[] = [];
  await app.scheduled({} as ScheduledEvent, {}, {
    waitUntil: (promise: Promise<unknown>) => void waiting.push(promise),
  } as ExecutionContext);
  return Promise.allSettled(waiting);
}

describe("the daily trigger", () => {
  beforeEach(() => vi.clearAllMocks());

  it("runs the wallet reminders and the group recurring items", async () => {
    await runDailyTrigger();

    expect(handleScheduled).toHaveBeenCalledOnce();
    expect(handleRecurringSchedule).toHaveBeenCalledOnce();
  });

  it("runs one even when the other fails", async () => {
    vi.mocked(handleScheduled).mockRejectedValueOnce(new Error("no email"));

    await runDailyTrigger();

    expect(handleRecurringSchedule).toHaveBeenCalledOnce();
  });
});
