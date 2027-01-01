import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  type AnyRoute,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: { listGroups: vi.fn(), getBalances: vi.fn() },
    friends: { listFriends: vi.fn(), listPendingRequests: vi.fn() },
  },
  orpc: {
    inbox: {
      getPendingCount: {
        key: () => ["pending-count"],
        queryOptions: () => ({
          queryKey: ["pending-count"],
          queryFn: async () => ({ data: { count: 0 }, error: null }),
        }),
      },
    },
    wallet: {
      listBills: {
        queryOptions: () => ({
          queryKey: ["wallet-bills"],
          queryFn: async () => ({ data: [], error: null }),
        }),
      },
      getDashboard: {
        queryOptions: () => ({
          queryKey: ["wallet-dashboard"],
          queryFn: async () => {
            const { dashboard } = await import("@/components/v2/wallet/__tests__/fixtures");
            return { data: dashboard(), error: null };
          },
        }),
      },
    },
  },
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn(), reset: vi.fn() }));
vi.mock("@/lib/auth/auth-client", () => ({ authClient: {} }));
vi.mock("@/server-functions/set-theme", () => ({ setTheme: vi.fn() }));

import { api } from "@/lib/api-client";
import { usesShell } from "@/components/v2/shell/uses-shell";
import { Route as LayoutRoute } from "../_authenticated";
import { Route as FriendsRoute } from "../_authenticated/friends/index";
import { GroupsIndex } from "../_authenticated/groups/index";
import { Route as NotificationsRoute } from "../_authenticated/notifications/index";

async function renderAt(url: string, beforeEveryLoad?: () => Promise<void>) {
  window.scrollTo = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRootRouteWithContext<Record<string, unknown>>()({
    beforeLoad: () => beforeEveryLoad?.(),
    component: Outlet,
  });
  const layout = createRoute({
    getParentRoute: () => root,
    id: "_authenticated",
    validateSearch: LayoutRoute.options.validateSearch as never,
    beforeLoad: LayoutRoute.options.beforeLoad as never,
    loader: LayoutRoute.options.loader as never,
    component: LayoutRoute.options.component,
  }) as unknown as AnyRoute;
  const page = (path: string, text: string) =>
    createRoute({ getParentRoute: () => layout, path, component: () => <p>{text}</p> });
  const friends = createRoute({
    getParentRoute: () => layout,
    path: "/friends",
    beforeLoad: FriendsRoute.options.beforeLoad as never,
  }) as unknown as AnyRoute;
  const notifications = createRoute({
    getParentRoute: () => layout,
    path: "/notifications",
    beforeLoad: NotificationsRoute.options.beforeLoad as never,
  }) as unknown as AnyRoute;
  const router = createRouter({
    routeTree: root.addChildren([
      layout.addChildren([
        createRoute({ getParentRoute: () => layout, path: "/groups", component: GroupsIndex }),
        page("/groups/$groupId", "group screen"),
        page("/join/$inviteCode", "join screen"),
        page("/inbox", "inbox screen"),
        friends,
        notifications,
      ]),
    ]),
    history: createMemoryHistory({ initialEntries: [url] }),
    context: {
      queryClient,
      isAuthenticated: true,
      session: { user: { name: "Andrea Salas", email: "andrea@example.com" } },
      theme: "light",
    },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.groups.listGroups).mockResolvedValue({ data: [], error: null });
  vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
  vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
    data: { received: [], sent: [] },
    error: null,
  });
});

describe("usesShell", () => {
  it.each([
    [["__root__", "/_authenticated", "/_authenticated/groups/$groupId"], true],
    [["__root__", "/_authenticated", "/_authenticated/join/$inviteCode"], false],
    [["__root__", "/auth/login"], false],
    [["__root__", "/s/$token"], false],
    [["__root__", "/"], false],
  ])("for %j is %j", (ids, expected) => {
    expect(usesShell(ids.map((routeId) => ({ routeId })))).toBe(expected);
  });
});

describe("the signed-in layout", () => {
  it("puts screens inside the shell", async () => {
    await renderAt("/groups/g-1");

    expect(await screen.findByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveTextContent("group screen");
  });

  it("leaves the join page on its own", async () => {
    await renderAt("/join/ABC123");

    expect(await screen.findByText("join screen")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();
  });

  it("opens Friends from the address and drops it on close", async () => {
    const user = userEvent.setup();
    const { router } = await renderAt("/groups/g-1?friends=requests");

    expect(await screen.findByRole("dialog", { name: "Friends" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /requests/ })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(router.state.location.pathname).toBe("/groups/g-1");
  });

  it("opens Friends from the sidebar, keeping the other search params and the scroll", async () => {
    const user = userEvent.setup();
    const { router } = await renderAt("/groups/g-1?tab=activity");
    const navigate = vi.spyOn(router, "navigate");
    const entries = router.history.length;

    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    await user.click(await screen.findByRole("menuitem", { name: "Friends" }));

    expect(await screen.findByRole("dialog", { name: "Friends" })).toBeInTheDocument();
    expect(router.history.length).toBe(entries + 1);
    expect(router.state.location.search).toEqual({ tab: "activity", friends: "list" });
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ resetScroll: false }));
  });

  it("leaves no extra Back step after closing Friends", async () => {
    const user = userEvent.setup();
    const { router } = await renderAt("/groups");
    await act(() => router.navigate({ to: "/groups/$groupId", params: { groupId: "g-1" } }));

    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    await user.click(await screen.findByRole("menuitem", { name: "Friends" }));
    await screen.findByRole("dialog", { name: "Friends" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe("/groups/g-1");

    act(() => router.history.back());

    await waitFor(() => expect(router.state.location.pathname).toBe("/groups"));
  });

  it("goes back only once when Escape is pressed twice on a slow connection", async () => {
    const user = userEvent.setup();
    let held: Promise<void> | undefined;
    const { router } = await renderAt("/groups", () => held ?? Promise.resolve());
    await act(() => router.navigate({ to: "/groups/$groupId", params: { groupId: "g-1" } }));
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    await user.click(await screen.findByRole("menuitem", { name: "Friends" }));
    await screen.findByRole("dialog", { name: "Friends" });

    let release!: () => void;
    held = new Promise((resolve) => (release = resolve));
    await user.keyboard("{Escape}");
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    await user.keyboard("{Escape}");
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    release();

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe("/groups/g-1");
  });

  // Safari does not focus a button that is clicked, so nothing remembers where
  // the person was. `fireEvent.click` behaves the same way.
  it("returns to the menu button when Friends, opened from the menu, closes", async () => {
    const user = userEvent.setup();
    await renderAt("/groups/g-1");

    fireEvent.click(await screen.findByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    fireEvent.click(within(menu).getByRole("button", { name: "Account menu" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Friends" }));
    await screen.findByRole("dialog", { name: "Friends" });
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.getByRole("button", { name: "Open menu" })).toHaveFocus());
  });

  // The loader fetches them; the sidebar and the groups screen mount right after.
  it("asks for the groups once, not again on the way to the groups screen", async () => {
    const { router } = await renderAt("/groups/g-1");
    await screen.findByRole("main");
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    await act(() => router.navigate({ to: "/groups" }));
    await screen.findByRole("heading", { name: /pick a group|not in a group/i });

    expect(api.groups.listGroups).toHaveBeenCalledTimes(1);
  });

  it("asks again on the next screen after something changed them", async () => {
    const { router, queryClient } = await renderAt("/join/ABC123");
    await screen.findByText("join screen");
    const calls = vi.mocked(api.groups.listGroups).mock.calls.length;

    await act(() => queryClient.invalidateQueries({ queryKey: ["groups"] }));
    await act(() => router.navigate({ to: "/groups/$groupId", params: { groupId: "g-1" } }));

    await waitFor(() =>
      expect(vi.mocked(api.groups.listGroups).mock.calls.length).toBeGreaterThan(calls),
    );
  });

  it("shows the screen when the groups cannot be prefetched", async () => {
    vi.mocked(api.groups.listGroups).mockRejectedValue(new Error("down"));
    await renderAt("/groups/g-1");

    expect(await screen.findByRole("main")).toHaveTextContent("group screen");
  });

  it("ignores an unknown value", async () => {
    await renderAt("/groups/g-1?friends=nope");

    await screen.findByRole("main");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sends the old friends page to the Friends sheet", async () => {
    const { router } = await renderAt("/friends");

    expect(await screen.findByRole("dialog", { name: "Friends" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/inbox");
    expect(router.state.location.search).toEqual({ friends: "list" });
  });

  it("sends the old notifications page to the inbox", async () => {
    const { router } = await renderAt("/notifications");

    expect(await screen.findByText("inbox screen")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/inbox");
  });

  it("opens the add sheet from the address, and reads it as a number", async () => {
    const { router } = await renderAt('/groups/g-1?add="1"');

    expect(await screen.findByRole("dialog", { name: "Add" })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ add: 1 });
  });

  it("keeps an address that asks for a repeating one, and leaves it on closing", async () => {
    const user = userEvent.setup();
    const { router } = await renderAt("/groups/g-1?add=repeat");

    expect(await screen.findByRole("dialog", { name: "Add" })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ add: "repeat" });

    await user.keyboard("{Escape}");

    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it("shows one sheet when the address asks for two", async () => {
    await renderAt("/groups/g-1?add=1&friends=list");

    expect(await screen.findByRole("dialog", { name: "Add" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Friends" })).not.toBeInTheDocument();
  });

  it.each(["add=1", "edit=e1"])(
    "drops people and settings from an address that also has %s, so closing leaves neither",
    async (sheet) => {
      const user = userEvent.setup();
      const { router } = await renderAt(`/groups/g-1?panel=people&view=person&${sheet}`);
      await screen.findByRole("dialog");
      expect(router.state.location.search).not.toHaveProperty("panel");

      await user.keyboard("{Escape}");

      await waitFor(() => expect(router.state.location.search).toEqual({ view: "person" }));
    },
  );

  it("leaves no extra Back step after closing the add sheet", async () => {
    const user = userEvent.setup();
    const { router } = await renderAt("/groups");
    await act(() => router.navigate({ to: "/groups/$groupId", params: { groupId: "g-1" } }));

    await user.click(await screen.findByTestId("add-expense"));
    await screen.findByRole("dialog", { name: "Add" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe("/groups/g-1");

    act(() => router.history.back());

    await waitFor(() => expect(router.state.location.pathname).toBe("/groups"));
  });

  it("closes the phone menu for the add sheet and returns to its button", async () => {
    const user = userEvent.setup();
    await renderAt("/groups/g-1");

    fireEvent.click(await screen.findByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    fireEvent.click(within(menu).getByTestId("add-expense"));
    await screen.findByRole("dialog", { name: "Add" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Menu" })).not.toBeInTheDocument(),
    );
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.getByRole("button", { name: "Open menu" })).toHaveFocus());
  });

  it("asks an anonymous visitor to sign in", async () => {
    await expect(async () =>
      (LayoutRoute.options.beforeLoad as (ctx: unknown) => unknown)({
        context: { isAuthenticated: false },
        location: { href: "/groups/g-1" },
      }),
    ).rejects.toMatchObject({
      options: { to: "/auth/login", search: { redirect: "/groups/g-1" } },
    });
  });
});
