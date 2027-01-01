import { describe, it, expect, vi, beforeEach } from "vitest";
import { InternalError } from "@rakoi/application/errors";
import { runScheduledJobs } from "../scheduled-jobs";

describe("runScheduledJobs", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("still runs billing when rates fail", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const billing = vi.fn().mockResolvedValue(undefined);
    const rates = vi.fn().mockRejectedValue(new Error("rates down"));

    await expect(
      runScheduledJobs([
        { name: "billing", run: billing },
        { name: "rates", run: rates },
      ]),
    ).resolves.toBeUndefined();

    expect(billing).toHaveBeenCalledOnce();
    expect(rates).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledWith("[cron] rates job failed:", expect.any(Error));
  });

  it("still runs rates when billing fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const billing = vi.fn().mockRejectedValue(new Error("billing down"));
    const rates = vi.fn().mockResolvedValue(undefined);

    await expect(
      runScheduledJobs([
        { name: "billing", run: billing },
        { name: "rates", run: rates },
      ]),
    ).resolves.toBeUndefined();

    expect(billing).toHaveBeenCalledOnce();
    expect(rates).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledWith("[cron] billing job failed:", expect.any(Error));
  });

  it("logs every failure", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await runScheduledJobs([
      { name: "billing", run: vi.fn().mockRejectedValue(new Error("billing down")) },
      { name: "rates", run: vi.fn().mockRejectedValue(new Error("rates down")) },
    ]);

    expect(error).toHaveBeenCalledTimes(2);
  });

  it("logs the underlying cause of a failed job", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const cause = new Error("The operation was aborted due to timeout");
    const failure = new InternalError({ operation: "refreshExchangeRates:fetch", cause });

    await runScheduledJobs([{ name: "rates", run: vi.fn().mockRejectedValue(failure) }]);

    expect(error).toHaveBeenCalledWith("[cron] rates job failed:", failure, "cause:", cause);
  });
});
