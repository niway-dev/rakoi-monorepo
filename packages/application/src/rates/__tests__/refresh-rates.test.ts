import { describe, it, expect, vi, beforeEach } from "vitest";
import { Effect, Layer } from "effect";
import { refreshExchangeRates } from "../refresh-rates";
import { ExchangeRateRepo, RateSource } from "../../services";
import { mockExchangeRateRepo } from "../../__tests__/mocks/repos";
import { InternalError } from "../../errors";
import type { IRateSource, RateQuote } from "@rakoi/domain/rates";
import type { ExchangeRate } from "@rakoi/domain/types";

const NOW = new Date("2027-01-01T09:00:00.000Z");

const QUOTES: RateQuote[] = [
  { quoteCurrency: "PEN", rate: "3.50000000", rateDate: "2027-01-01" },
  { quoteCurrency: "COP", rate: "3455.34000000", rateDate: "2027-01-01" },
  { quoteCurrency: "CLP", rate: "1022.79000000", rateDate: "2027-01-01" },
  { quoteCurrency: "ARS", rate: "1628.48000000", rateDate: "2027-01-01" },
  { quoteCurrency: "EUR", rate: "0.94306000", rateDate: "2027-01-02" },
  { quoteCurrency: "JPY", rate: "162.62000000", rateDate: "2027-01-02" },
  { quoteCurrency: "MXN", rate: "20.00500000", rateDate: "2027-01-01" },
  { quoteCurrency: "BRL", rate: "5.70060000", rateDate: "2027-01-01" },
  { quoteCurrency: "GBP", rate: "0.78595000", rateDate: "2027-01-02" },
];

function mockRateSource(quotes: RateQuote[] = QUOTES): IRateSource {
  return {
    source: "frankfurter",
    fetchRates: vi.fn().mockResolvedValue(quotes),
  };
}

function storedRate(overrides: Partial<ExchangeRate> = {}): ExchangeRate {
  return {
    id: "rate-1",
    baseCurrency: "USD",
    quoteCurrency: "PEN",
    rate: "3.40000000",
    rateDate: "2026-12-31",
    fetchedAt: new Date("2026-12-31T09:00:00.000Z"),
    source: "frankfurter",
    ...overrides,
  };
}

function makeLayer(
  options: { repo?: ReturnType<typeof mockExchangeRateRepo>; source?: IRateSource } = {},
) {
  const repo = options.repo ?? mockExchangeRateRepo();
  const source = options.source ?? mockRateSource();
  return {
    layer: Layer.mergeAll(Layer.succeed(ExchangeRateRepo, repo), Layer.succeed(RateSource, source)),
    repo,
    source,
  };
}

function run(layer: Layer.Layer<ExchangeRateRepo | RateSource>, now: Date = NOW) {
  return Effect.runPromise(refreshExchangeRates(now).pipe(Effect.provide(layer)));
}

describe("refreshExchangeRates", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("saves all nine quotes with their own date and the fetch time", async () => {
    const { layer, repo } = makeLayer();
    vi.mocked(repo.getLatestAll).mockResolvedValue([]);
    vi.mocked(repo.upsertMany).mockResolvedValue({ inserted: 9, updated: 0 });

    const result = await run(layer);

    expect(result).toEqual({ saved: 9, rejected: [] });
    expect(repo.getLatestAll).toHaveBeenCalledWith("USD");
    expect(repo.upsertMany).toHaveBeenCalledWith(
      QUOTES.map((quote) => ({
        baseCurrency: "USD",
        quoteCurrency: quote.quoteCurrency,
        rate: quote.rate,
        rateDate: quote.rateDate,
        fetchedAt: NOW,
        source: "frankfurter",
      })),
    );
  });

  it("keeps a quote's own date even when it is one day ahead", async () => {
    const { layer, repo } = makeLayer();
    vi.mocked(repo.getLatestAll).mockResolvedValue([]);
    vi.mocked(repo.upsertMany).mockResolvedValue({ inserted: 9, updated: 0 });

    await run(layer);

    const saved = vi.mocked(repo.upsertMany).mock.calls[0]![0];
    expect(saved.find((rate) => rate.quoteCurrency === "EUR")?.rateDate).toBe("2027-01-02");
  });

  it("does not run the 10x check when there is no stored rate", async () => {
    const { layer, repo } = makeLayer({
      source: mockRateSource([
        { quoteCurrency: "PEN", rate: "1000.00000000", rateDate: "2027-01-01" },
      ]),
    });
    vi.mocked(repo.getLatestAll).mockResolvedValue([]);
    vi.mocked(repo.upsertMany).mockResolvedValue({ inserted: 1, updated: 0 });

    await expect(run(layer)).resolves.toEqual({ saved: 1, rejected: [] });
  });

  it("rejects a non-positive rate, logs it, and saves the others", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { layer, repo } = makeLayer({
      source: mockRateSource([
        { quoteCurrency: "PEN", rate: "0.00000000", rateDate: "2027-01-01" },
        { quoteCurrency: "EUR", rate: "0.94306000", rateDate: "2027-01-02" },
      ]),
    });
    vi.mocked(repo.getLatestAll).mockResolvedValue([storedRate()]);
    vi.mocked(repo.upsertMany).mockResolvedValue({ inserted: 1, updated: 0 });

    const result = await run(layer);

    expect(result.saved).toBe(1);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]).toMatchObject({ quoteCurrency: "PEN" });
    expect(repo.upsertMany).toHaveBeenCalledWith([
      expect.objectContaining({ quoteCurrency: "EUR", rateDate: "2027-01-02" }),
    ]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("PEN"));
  });

  it("rejects a rate more than 10 times up or down from the last stored rate", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { layer, repo } = makeLayer({
      source: mockRateSource([
        { quoteCurrency: "PEN", rate: "35.00000001", rateDate: "2027-01-01" },
        { quoteCurrency: "EUR", rate: "0.09999999", rateDate: "2027-01-02" },
        { quoteCurrency: "GBP", rate: "10.00000000", rateDate: "2027-01-02" },
      ]),
    });
    vi.mocked(repo.getLatestAll).mockResolvedValue([
      storedRate({ quoteCurrency: "PEN", rate: "3.50000000" }),
      storedRate({ quoteCurrency: "EUR", rate: "1.00000000" }),
      storedRate({ quoteCurrency: "GBP", rate: "1.00000000" }),
    ]);
    vi.mocked(repo.upsertMany).mockResolvedValue({ inserted: 1, updated: 0 });

    const result = await run(layer);

    expect(result.saved).toBe(1);
    expect(result.rejected.map((r) => r.quoteCurrency)).toEqual(["PEN", "EUR"]);
    expect(repo.upsertMany).toHaveBeenCalledWith([
      expect.objectContaining({ quoteCurrency: "GBP", rate: "10.00000000" }),
    ]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("accepts a rate exactly 10 times down from the last stored rate", async () => {
    const { layer, repo } = makeLayer({
      source: mockRateSource([
        { quoteCurrency: "EUR", rate: "0.10000000", rateDate: "2027-01-02" },
      ]),
    });
    vi.mocked(repo.getLatestAll).mockResolvedValue([
      storedRate({ quoteCurrency: "EUR", rate: "1.00000000" }),
    ]);
    vi.mocked(repo.upsertMany).mockResolvedValue({ inserted: 1, updated: 0 });

    const result = await run(layer);

    expect(result).toEqual({ saved: 1, rejected: [] });
    expect(repo.upsertMany).toHaveBeenCalledWith([
      expect.objectContaining({ quoteCurrency: "EUR", rate: "0.10000000" }),
    ]);
  });

  it("rejects a rate that does not fit numeric(18,8) and saves the others", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { layer, repo } = makeLayer({
      source: mockRateSource([
        { quoteCurrency: "PEN", rate: "10000000000.00000000", rateDate: "2027-01-01" },
        { quoteCurrency: "EUR", rate: "0.94306000", rateDate: "2027-01-02" },
        { quoteCurrency: "GBP", rate: "9999999999.99999999", rateDate: "2027-01-02" },
      ]),
    });
    vi.mocked(repo.getLatestAll).mockResolvedValue([]);
    vi.mocked(repo.upsertMany).mockResolvedValue({ inserted: 2, updated: 0 });

    const result = await run(layer);

    expect(result.saved).toBe(2);
    expect(result.rejected).toEqual([
      expect.objectContaining({
        quoteCurrency: "PEN",
        reason: expect.stringMatching(/numeric\(18,8\)/),
      }),
    ]);
    expect(repo.upsertMany).toHaveBeenCalledWith([
      expect.objectContaining({ quoteCurrency: "EUR" }),
      expect.objectContaining({ quoteCurrency: "GBP", rate: "9999999999.99999999" }),
    ]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("PEN"));
  });

  it("saves missing currencies' accepted rows and leaves the rest untouched", async () => {
    const { layer, repo } = makeLayer({
      source: mockRateSource([
        { quoteCurrency: "PEN", rate: "3.50000000", rateDate: "2027-01-01" },
      ]),
    });
    vi.mocked(repo.getLatestAll).mockResolvedValue([
      storedRate({ quoteCurrency: "EUR", rate: "0.94306000", rateDate: "2026-12-31" }),
    ]);
    vi.mocked(repo.upsertMany).mockResolvedValue({ inserted: 1, updated: 0 });

    const result = await run(layer);

    expect(result).toEqual({ saved: 1, rejected: [] });
    expect(repo.upsertMany).toHaveBeenCalledWith([
      expect.objectContaining({ quoteCurrency: "PEN" }),
    ]);
  });

  it("does not upsert anything when the source times out or fails, keeping the cause", async () => {
    const failure = new Error("The operation was aborted due to timeout");
    const source: IRateSource = {
      source: "frankfurter",
      fetchRates: vi.fn().mockRejectedValue(failure),
    };
    const { layer, repo } = makeLayer({ source });

    const error = await run(layer).then(
      () => null,
      (err: unknown) => err,
    );
    expect(error).toBeInstanceOf(InternalError);
    expect((error as InternalError).operation).toBe("refreshExchangeRates:fetch");
    expect((error as InternalError).cause).toBe(failure);
    expect(repo.getLatestAll).not.toHaveBeenCalled();
    expect(repo.upsertMany).not.toHaveBeenCalled();
  });

  it("fails with InternalError and keeps the cause when loading stored rates fails", async () => {
    const failure = new Error("db select failed");
    const { layer, repo } = makeLayer();
    vi.mocked(repo.getLatestAll).mockRejectedValue(failure);

    const error = await run(layer).then(
      () => null,
      (err: unknown) => err,
    );
    expect(error).toBeInstanceOf(InternalError);
    expect((error as InternalError).operation).toBe("refreshExchangeRates:getLatest");
    expect((error as InternalError).cause).toBe(failure);
    expect(repo.upsertMany).not.toHaveBeenCalled();
  });

  it("fails with InternalError and keeps the cause when the repository upsert fails", async () => {
    const failure = new Error("db down");
    const { layer, repo } = makeLayer();
    vi.mocked(repo.getLatestAll).mockResolvedValue([]);
    vi.mocked(repo.upsertMany).mockRejectedValue(failure);

    const error = await run(layer).then(
      () => null,
      (err: unknown) => err,
    );
    expect(error).toBeInstanceOf(InternalError);
    expect((error as InternalError).operation).toBe("refreshExchangeRates:upsert");
    expect((error as InternalError).cause).toBe(failure);
  });
});
