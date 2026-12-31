import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getDashboard = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api-client", () => ({
  orpc: {
    wallet: {
      key: () => ["wallet"],
      getDashboard: {
        queryOptions: ({ input }: { input: unknown }) => ({
          queryKey: ["wallet", "getDashboard", input],
          queryFn: () => getDashboard(input),
        }),
      },
      listBills: {
        queryOptions: () => ({
          queryKey: ["wallet", "listBills"],
          queryFn: async () => ({ data: [], error: null }),
        }),
      },
      confirmEntry: { mutationOptions: () => ({}) },
      skipEntry: { mutationOptions: () => ({}) },
      unskipEntry: { mutationOptions: () => ({}) },
      unconfirmBillEntry: { mutationOptions: () => ({}) },
      updateBillEntryOverride: { mutationOptions: () => ({}) },
      syncEntry: { mutationOptions: () => ({}) },
      deleteEntry: { mutationOptions: () => ({}) },
    },
  },
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

import { dashboard } from "@/components/v2/wallet/__tests__/fixtures";
import { renderInRouter } from "@/components/v2/shell/__tests__/render-in-router";
import { Route } from "../index";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 31, 15, 0));
  vi.clearAllMocks();
  getDashboard.mockResolvedValue({ data: dashboard(), error: null });
});

afterEach(() => vi.useRealTimers());

const search = (raw: Record<string, unknown>) =>
  (Route.options.validateSearch as (s: Record<string, unknown>) => object)(raw);

/** Runs the loader and returns what it asked the cache to fetch. */
async function prefetched(month?: string) {
  const prefetchQuery = vi.fn(async (_options: { queryKey: unknown }) => {});
  const loader = Route.options.loader as (args: object) => unknown;
  await loader({ context: { queryClient: { prefetchQuery } }, deps: { month } });
  return prefetchQuery.mock.calls[0]![0];
}

describe("/wallet", () => {
  it("takes a month from the address, and drops one that is not a month", () => {
    expect(search({ month: "2026-11" })).toEqual({ month: "2026-11" });
    for (const month of ["2026-13", "november", 202611, undefined]) {
      expect(search({ month })).toEqual({ month: undefined });
    }
  });

  it("loads the month the page will ask for", async () => {
    expect(await prefetched("2026-11")).toMatchObject({
      queryKey: ["wallet", "getDashboard", { month: "2026-11" }],
      // The page says when it fails.
      meta: { reportsOwnErrors: true },
    });
    expect(await prefetched()).toMatchObject({
      queryKey: ["wallet", "getDashboard", { month: "2026-12" }],
    });
  });

  it("moves the month in the address, keeping what else is there", async () => {
    const user = userEvent.setup();
    const Page = Route.options.component!;
    const { router } = await renderInRouter(<Page />, "/wallet?friends=list");

    await user.click(await screen.findByRole("button", { name: "Previous month" }));

    await waitFor(() =>
      expect(router.state.location.search).toEqual({ friends: "list", month: "2026-11" }),
    );
    await waitFor(() => expect(getDashboard).toHaveBeenLastCalledWith({ month: "2026-11" }));
  });
});
