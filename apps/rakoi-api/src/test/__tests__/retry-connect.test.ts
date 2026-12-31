import { describe, expect, it, vi } from "vitest";
import { retryConnect } from "../retry-connect";

type Send = Parameters<typeof retryConnect>[0];

function fetchError(code: string): TypeError {
  return new TypeError("fetch failed", { cause: Object.assign(new Error(code), { code }) });
}

describe("retryConnect", () => {
  it("sends the request again when the connection never opened", async () => {
    const send = vi
      .fn<Send>()
      .mockRejectedValueOnce(fetchError("UND_ERR_CONNECT_TIMEOUT"))
      .mockResolvedValueOnce(new Response("ok"));

    const response = await retryConnect(send)("https://db.test/sql", { method: "POST" });

    expect(await response.text()).toBe("ok");
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith("https://db.test/sql", { method: "POST" });
  });

  it("gives up after three attempts and reports the connection error", async () => {
    const error = fetchError("UND_ERR_CONNECT_TIMEOUT");
    const send = vi.fn<Send>().mockRejectedValue(error);

    await expect(retryConnect(send)("https://db.test/sql")).rejects.toBe(error);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it.each(["ECONNRESET", "UND_ERR_SOCKET", "UND_ERR_HEADERS_TIMEOUT"])(
    "never repeats a request the database may have run (%s)",
    async (code) => {
      const error = fetchError(code);
      const send = vi.fn<Send>().mockRejectedValue(error);

      await expect(retryConnect(send)("https://db.test/sql")).rejects.toBe(error);
      expect(send).toHaveBeenCalledTimes(1);
    },
  );
});
