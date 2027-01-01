import { describe, expect, it, vi } from "vitest";
import { FrankfurterRateSource, type FetchFn } from "../frankfurter-rate-source";
import fixture from "./fixtures/frankfurter-v2.json";

const URL =
  "https://api.frankfurter.dev/v2/rates?base=USD&quotes=PEN,COP,CLP,ARS,EUR,JPY,MXN,BRL,GBP";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("FrankfurterRateSource", () => {
  it("requests the Frankfurter v2 URL with no identifying headers", async () => {
    const fetchMock = vi.fn<FetchFn>().mockResolvedValue(jsonResponse(fixture));
    const source = new FrankfurterRateSource({ fetch: fetchMock });

    await source.fetchRates();

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(URL);
    expect(init?.method).toBeUndefined();
    expect(init?.headers).toEqual({ Accept: "application/json" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("parses the nine fixture rows to scale-8 strings with each quote's own date", async () => {
    const fetchMock = vi.fn<FetchFn>().mockResolvedValue(jsonResponse(fixture));
    const source = new FrankfurterRateSource({ fetch: fetchMock });

    await expect(source.fetchRates()).resolves.toEqual([
      { quoteCurrency: "ARS", rate: "1628.48000000", rateDate: "2027-01-01" },
      { quoteCurrency: "BRL", rate: "5.70060000", rateDate: "2027-01-01" },
      { quoteCurrency: "CLP", rate: "1022.79000000", rateDate: "2027-01-01" },
      { quoteCurrency: "COP", rate: "3455.34000000", rateDate: "2027-01-01" },
      { quoteCurrency: "EUR", rate: "0.94306000", rateDate: "2027-01-02" },
      { quoteCurrency: "GBP", rate: "0.78595000", rateDate: "2027-01-02" },
      { quoteCurrency: "JPY", rate: "162.62000000", rateDate: "2027-01-02" },
      { quoteCurrency: "MXN", rate: "20.00500000", rateDate: "2027-01-01" },
      { quoteCurrency: "PEN", rate: "3.50000000", rateDate: "2027-01-01" },
    ]);
  });

  it("formats scientific-notation numbers as fixed 8-decimal strings", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse([{ date: "2027-01-01", base: "USD", quote: "PEN", rate: 1e-7 }]),
      );
    const source = new FrankfurterRateSource({ fetch: fetchMock });

    await expect(source.fetchRates()).resolves.toEqual([
      { quoteCurrency: "PEN", rate: "0.00000010", rateDate: "2027-01-01" },
    ]);
  });

  it("rejects a response that does not match the schema", async () => {
    const fetchMock = vi
      .fn<FetchFn>()
      .mockResolvedValue(jsonResponse([{ date: "2027-01-01", base: "USD", quote: "PEN" }]));
    const source = new FrankfurterRateSource({ fetch: fetchMock });

    await expect(source.fetchRates()).rejects.toThrow();
  });

  it("calls the default global fetch without the source as receiver", async () => {
    const fetchSpy = vi.fn(function (this: unknown) {
      if (this !== undefined) {
        throw new TypeError("Illegal invocation");
      }
      return Promise.resolve(jsonResponse(fixture));
    });
    vi.stubGlobal("fetch", fetchSpy);
    try {
      const source = new FrankfurterRateSource();

      await expect(source.fetchRates()).resolves.toHaveLength(9);
      expect(fetchSpy).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects a non-OK HTTP response", async () => {
    const fetchMock = vi
      .fn<FetchFn>()
      .mockResolvedValue(jsonResponse({ error: "unavailable" }, 503));
    const source = new FrankfurterRateSource({ fetch: fetchMock });

    await expect(source.fetchRates()).rejects.toThrow(/503/);
  });

  it("cancels the response body before throwing on a non-OK response", async () => {
    const response = jsonResponse({ error: "unavailable" }, 503);
    const cancel = vi.spyOn(response.body!, "cancel");
    const fetchMock = vi.fn<FetchFn>().mockResolvedValue(response);
    const source = new FrankfurterRateSource({ fetch: fetchMock });

    await expect(source.fetchRates()).rejects.toThrow(/503/);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("aborts after the timeout", async () => {
    const fetchMock = vi.fn<FetchFn>((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    });
    const source = new FrankfurterRateSource({ fetch: fetchMock, timeoutMs: 5 });

    await expect(source.fetchRates()).rejects.toThrow();
  });
});
