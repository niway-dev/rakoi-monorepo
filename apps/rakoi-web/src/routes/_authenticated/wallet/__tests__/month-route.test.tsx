import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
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
  vi.stubEnv("TZ", "America/Lima");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 31, 15, 0));
  vi.clearAllMocks();
  getDashboard.mockResolvedValue({ data: dashboard(), error: null });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// A server has no document.
const onServer = () => vi.stubGlobal("document", undefined);

const search = (raw: Record<string, unknown>) =>
  (Route.options.validateSearch as (s: Record<string, unknown>) => object)(raw);

/** Runs the loader and returns what it asked the cache to fetch. */
async function prefetched(month?: string) {
  const prefetchQuery = vi.fn(async (_options: { queryKey: unknown }) => {});
  const loader = Route.options.loader as (args: object) => unknown;
  await loader({
    context: { queryClient: { prefetchQuery } },
    deps: { month },
  });
  return prefetchQuery.mock.calls[0]?.[0];
}

/**
 * The page in a router of its own, with its loader, under a root that takes as
 * long as `session.answer` before each move, as the app asks who is signed in.
 */
async function inRouter() {
  window.scrollTo = vi.fn();
  const session = { answer: Promise.resolve() };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const root = createRootRoute({
    beforeLoad: () => session.answer,
    component: Outlet,
  });
  const wallet = createRoute({
    getParentRoute: () => root,
    path: "/wallet",
    validateSearch: Route.options.validateSearch as never,
    loaderDeps: Route.options.loaderDeps as never,
    loader: Route.options.loader as never,
    component: Route.options.component,
  });
  const router = createRouter({
    routeTree: root.addChildren([wallet as never]),
    history: createMemoryHistory({ initialEntries: ["/wallet"] }),
    context: { queryClient } as never,
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Previous month" });
  await waitFor(() => expect(asked()).toEqual(["2026-12"]));
  return { router, session };
}

const asked = () => getDashboard.mock.calls.map(([input]) => (input as { month: string }).month);
const settled = () => new Promise((resolve) => setTimeout(resolve, 100));

describe("/wallet", () => {
  it("takes a month from the address, and drops one that is not a month", () => {
    expect(search({ month: "2026-11" })).toEqual({ month: "2026-11" });
    for (const month of ["2026-13", "november", 202611, undefined]) {
      expect(search({ month })).toEqual({ month: undefined });
    }
  });

  it("loads the month the page will ask for, on the server", async () => {
    onServer();
    expect(await prefetched("2026-11")).toMatchObject({
      queryKey: ["wallet", "getDashboard", { month: "2026-11" }],
      // The page says when it fails.
      meta: { reportsOwnErrors: true },
    });
    expect(await prefetched()).toMatchObject({
      queryKey: ["wallet", "getDashboard", { month: "2026-12" }],
    });
  });

  // 8 pm on New Year's Eve in Lima: the server's first paint is January.
  it("loads the server's own month when the address has none", async () => {
    vi.setSystemTime(new Date("2027-01-01T01:00:00.000Z"));
    onServer();

    expect(await prefetched()).toMatchObject({
      queryKey: ["wallet", "getDashboard", { month: "2027-01" }],
    });
  });

  it("leaves the fetching to the screen in the browser", async () => {
    expect(await prefetched("2026-11")).toBeUndefined();
  });

  it("changes the month at once, and goes two months back on two quick presses", async () => {
    const user = userEvent.setup();
    const { router, session } = await inRouter();
    let signedIn = () => {};
    session.answer = new Promise<void>((resolve) => (signedIn = resolve));
    getDashboard.mockReturnValue(new Promise(() => {}));

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await user.click(screen.getByRole("button", { name: "Previous month" }));

    expect(await screen.findByText("October 2026")).toBeInTheDocument();
    expect(router.history.location.search).toContain("month=2026-10");
    expect(screen.getByRole("status", { name: "Loading your wallet" })).toBeInTheDocument();
    signedIn();
    await settled();
    expect(asked()).toEqual(["2026-12", "2026-11", "2026-10"]);
  });

  it("asks once for each month it moves to", async () => {
    const user = userEvent.setup();
    await inRouter();

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await screen.findByText("November 2026");
    await settled();
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await screen.findByText("December 2026");
    await settled();

    expect(asked()).toEqual(["2026-12", "2026-11", "2026-12"]);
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
