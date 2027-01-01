import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { walletMonthOptions } from "../use-wallet-dashboard";

vi.mock("@/lib/api-client", () => ({
  orpc: {
    wallet: {
      getDashboard: { queryOptions: ({ input }: { input: unknown }) => ({ queryKey: [input] }) },
    },
  },
}));

const inputFor = (month: string) => walletMonthOptions(month).queryKey[0];

describe("walletMonthOptions", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-06-15T12:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("tells the server which month I am in when I ask for an earlier one", () => {
    expect(inputFor("2026-05")).toEqual({ month: "2026-05", currentMonth: "2026-06" });
  });

  it("sends only the month for this month and later ones", () => {
    expect(inputFor("2026-06")).toEqual({ month: "2026-06" });
    expect(inputFor("2026-07")).toEqual({ month: "2026-07" });
  });
});
