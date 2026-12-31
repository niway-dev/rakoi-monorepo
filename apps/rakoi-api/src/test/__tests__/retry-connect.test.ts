import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { retryConnect } from "../retry-connect";

type Send = Parameters<typeof retryConnect>[0];

type Cause = { code: string; syscall?: string; message?: string; errors?: Cause[] };

function fetchError({ message, ...details }: Cause): TypeError {
  return new TypeError("fetch failed", { cause: Object.assign(new Error(message), details) });
}

const TIMED_OUT = { code: "UND_ERR_CONNECT_TIMEOUT" };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("retryConnect", () => {
  it("waits before each new attempt, so a short outage does not use them all up", async () => {
    const send = vi.fn<Send>().mockRejectedValue(fetchError(TIMED_OUT));
    const result = retryConnect(send)("https://db.test/sql").catch(() => "failed");

    await vi.advanceTimersByTimeAsync(999);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(send).toHaveBeenCalledTimes(3);
    expect(await result).toBe("failed");
  });

  it.each<[string, Cause]>([
    ["the connection timed out", TIMED_OUT],
    ["the name was not resolved", { code: "EAI_AGAIN", syscall: "getaddrinfo" }],
    ["the connection was refused", { code: "ECONNREFUSED", syscall: "connect" }],
    [
      "every address failed",
      {
        code: "ETIMEDOUT",
        errors: [
          { code: "ETIMEDOUT", syscall: "connect" },
          { code: "ENETUNREACH", syscall: "connect" },
        ],
      },
    ],
    [
      "it dropped during the TLS handshake",
      {
        code: "ECONNRESET",
        message: "Client network socket disconnected before secure TLS connection was established",
      },
    ],
  ])("sends the request again when %s", async (_reason, cause) => {
    const send = vi
      .fn<Send>()
      .mockRejectedValueOnce(fetchError(cause))
      .mockResolvedValueOnce(new Response("ok"));

    const request = retryConnect(send)("https://db.test/sql", { method: "POST" });
    await vi.runAllTimersAsync();

    const response = await request;
    expect(await response.text()).toBe("ok");
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith("https://db.test/sql", { method: "POST" });
  });

  it("gives up after three attempts and reports the connection error", async () => {
    const error = fetchError(TIMED_OUT);
    const send = vi.fn<Send>().mockRejectedValue(error);

    const rejection = expect(retryConnect(send)("https://db.test/sql")).rejects.toBe(error);
    await vi.runAllTimersAsync();

    await rejection;
    expect(send).toHaveBeenCalledTimes(3);
  });

  it.each<Cause>([
    { code: "ECONNRESET", syscall: "read" },
    { code: "UND_ERR_SOCKET" },
    { code: "UND_ERR_HEADERS_TIMEOUT" },
  ])("never repeats a request the database may have run ($code)", async (cause) => {
    const error = fetchError(cause);
    const send = vi.fn<Send>().mockRejectedValue(error);

    await expect(retryConnect(send)("https://db.test/sql")).rejects.toBe(error);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
