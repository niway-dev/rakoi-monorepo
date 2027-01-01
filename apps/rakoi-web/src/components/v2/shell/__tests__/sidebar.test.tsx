import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// What the wallet's month holds; a test can replace it.
const month = vi.hoisted(() => ({
  totals: [] as object[],
  asked: [] as unknown[],
}));

// The server and the browser's first paint have not hydrated yet.
const page = vi.hoisted(() => ({ hydrated: true }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useHydrated: () => page.hydrated,
}));

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: {
      listGroups: vi.fn(),
      createGroup: vi.fn(),
      joinGroup: vi.fn(),
      toggleGroupPin: vi.fn(),
      getBalances: vi.fn(),
    },
    friends: { listPendingRequests: vi.fn() },
  },
  orpc: {
    wallet: {
      listBills: {
        queryOptions: () => ({
          queryKey: ["wallet-bills"],
          queryFn: async () => ({ data: [], error: null }),
        }),
      },
      getDashboard: {
        queryOptions: ({ input }: { input: unknown }) => ({
          queryKey: ["wallet-dashboard", input],
          // The server's own total adds soles to dollars.
          queryFn: async () => {
            month.asked.push(input);
            return {
              data: { netBalance: 999999, totalsByCurrency: month.totals },
              error: null,
            };
          },
        }),
      },
    },
  },
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn(), reset: vi.fn() }));
vi.mock("@/server-functions/set-theme", () => ({ setTheme: vi.fn() }));
vi.mock("@rakoi/web-ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@rakoi/web-ui")>();
  return { ...actual, toast: { success: vi.fn(), error: vi.fn() } };
});

import { toast } from "@rakoi/web-ui";
import { api } from "@/lib/api-client";
import { captureException, track } from "@/lib/analytics";
import { inboxGroup, LUCIA, ME, request } from "../../inbox/__tests__/fixtures";
import { Sidebar } from "../sidebar";
import { groupSummary, renderInRouter } from "./render-in-router";

const GROUPS = [
  groupSummary({ id: "g-owed", name: "Viaje a Cusco", userBalance: 36500 }),
  groupSummary({ id: "g-owe", name: "Depa en Miraflores", userBalance: -18540 }),
  groupSummary({ id: "g-even", name: "Casa en Máncora", userBalance: 0 }),
  groupSummary({ id: "g-pin", name: "Fútbol", pinnedAt: "2026-12-01T00:00:00.000Z" }),
  groupSummary({ id: "g-old", name: "Archived trip", archivedAt: "2026-12-01T00:00:00.000Z" }),
];

function renderSidebar(path = "/groups") {
  return renderInRouter(
    <Sidebar
      user={{ name: "Andrea Salas", email: "andrea@example.com" }}
      theme="light"
      onOpenFriends={vi.fn()}
    />,
    path,
  );
}

const groupLink = (name: RegExp) => screen.findByRole("link", { name });

/** A group where someone says they paid me. */
const waiting = inboxGroup("g-owed", "Viaje a Cusco", {
  debts: [[LUCIA, ME, 5000]],
  payments: [{ from: LUCIA, to: ME, amount: 5000 }],
});

const requests = (count: number) =>
  vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
    data: { received: Array.from({ length: count }, (_, i) => request(`f-${i}`)), sent: [] },
    error: null,
  });

const soles = { currency: "PEN", totalIn: 208086, totalOut: 0 };

beforeEach(() => {
  month.totals = [soles];
  month.asked = [];
  page.hydrated = true;
  vi.clearAllMocks();
  vi.mocked(api.groups.listGroups).mockResolvedValue({ data: GROUPS, error: null });
  vi.mocked(api.groups.getBalances).mockImplementation(async ({ groupId }) => ({
    data: (groupId === "g-owed" ? waiting : inboxGroup(groupId, "Quiet")).balances!,
    error: null,
  }));
  requests(1);
});

describe("Sidebar groups", () => {
  it("labels each balance by its sign", async () => {
    await renderSidebar();

    expect(await groupLink(/Viaje a Cusco/)).toHaveTextContent(/S\/\s365\.00.*You're owed/);
    expect(await groupLink(/Depa en Miraflores/)).toHaveTextContent(/S\/\s185\.40.*You owe/);
    expect(await groupLink(/Fútbol/)).toHaveTextContent("Settled");
    expect(await groupLink(/Fútbol/)).not.toHaveTextContent("0.00");
  });

  it("keeps the full name on hand where a row cuts it short", async () => {
    await renderSidebar();
    await groupLink(/Depa en Miraflores/);

    expect(screen.getByTitle("Depa en Miraflores")).toHaveTextContent("Depa en Miraflores");
  });

  it("lists pinned groups first and leaves archived ones out", async () => {
    await renderSidebar();
    await groupLink(/Fútbol/);

    const list = screen.getByRole("list", { name: "Groups" });
    const links = within(list).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/groups/g-pin",
      "/groups/g-owed",
      "/groups/g-owe",
    ]);
    expect(within(links[0]!).getByRole("img", { name: "Pinned" })).toBeInTheDocument();
  });

  it("marks the open group as the current page", async () => {
    await renderSidebar("/groups/g-owe");

    expect(await groupLink(/Depa en Miraflores/)).toHaveAttribute("aria-current", "page");
    expect(await groupLink(/Viaje a Cusco/)).not.toHaveAttribute("aria-current");
  });

  it("filters by name and closes the search with Escape", async () => {
    const user = userEvent.setup();
    await renderSidebar();
    await groupLink(/Viaje a Cusco/);

    await user.click(screen.getByRole("button", { name: "Search groups" }));
    const input = screen.getByRole("searchbox", { name: "Search groups" });
    expect(input).toHaveFocus();
    await user.type(input, "depa");

    expect(screen.getByRole("link", { name: /Depa en Miraflores/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Viaje a Cusco/ })).not.toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "zzz");
    expect(screen.getByText("No group matches")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Viaje a Cusco/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search groups" })).toHaveFocus();
  });

  it("pins a group from its options menu", async () => {
    const user = userEvent.setup();
    vi.mocked(api.groups.toggleGroupPin).mockResolvedValue({
      data: { pinned: true },
      error: null,
    });
    await renderSidebar();
    await groupLink(/Viaje a Cusco/);

    await user.click(screen.getByRole("button", { name: "Options for Viaje a Cusco" }));
    await user.click(await screen.findByRole("menuitem", { name: "Pin group" }));

    await waitFor(() =>
      expect(api.groups.toggleGroupPin).toHaveBeenCalledWith({ groupId: "g-owed" }),
    );
  });

  it("offers to unpin a pinned group", async () => {
    const user = userEvent.setup();
    await renderSidebar();
    await groupLink(/Fútbol/);

    await user.click(screen.getByRole("button", { name: "Options for Fútbol" }));

    expect(await screen.findByRole("menuitem", { name: "Unpin group" })).toBeInTheDocument();
  });

  it("says when there is no group yet", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue({ data: [], error: null });
    await renderSidebar();

    expect(await screen.findByText("No groups yet")).toBeInTheDocument();
  });

  it("offers a retry when the list fails to load", async () => {
    vi.mocked(api.groups.listGroups).mockRejectedValueOnce(new Error("down"));
    const user = userEvent.setup();
    await renderSidebar();

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load groups.");
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await groupLink(/Viaje a Cusco/)).toBeInTheDocument();
  });
});

describe("Sidebar settled groups", () => {
  const section = () => screen.findByRole("button", { name: /Settled groups/ });

  it("folds the settled groups away with their count, and opens on a click", async () => {
    const user = userEvent.setup();
    await renderSidebar();

    // The pinned group is settled too, but a pin keeps it in the main list.
    const toggle = await section();
    expect(toggle).toHaveTextContent("1");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: /Casa en Máncora/ })).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const list = screen.getByRole("list", { name: "Settled groups" });
    expect(
      within(list)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/groups/g-even"]);

    await user.click(toggle);
    expect(screen.queryByRole("list", { name: "Settled groups" })).not.toBeInTheDocument();
  });

  it("starts open when the group on screen is settled, and can still be folded", async () => {
    const user = userEvent.setup();
    await renderSidebar("/groups/g-even");

    expect(await groupLink(/Casa en Máncora/)).toHaveAttribute("aria-current", "page");
    await user.click(await section());

    expect(screen.queryByRole("link", { name: /Casa en Máncora/ })).not.toBeInTheDocument();
  });

  it("keeps the focus on a settled group that a pin takes to the main list", async () => {
    const user = userEvent.setup();
    vi.mocked(api.groups.toggleGroupPin).mockResolvedValue({ data: { pinned: true }, error: null });
    await renderSidebar();
    await user.click(await section());

    await user.click(screen.getByRole("button", { name: "Options for Casa en Máncora" }));
    await user.click(await screen.findByRole("menuitem", { name: "Pin group" }));

    const list = screen.getByRole("list", { name: "Groups" });
    await waitFor(() =>
      expect(
        within(list).getByRole("button", { name: "Options for Casa en Máncora" }),
      ).toHaveFocus(),
    );
  });

  it("moves the focus to the section when an unpinned group folds into it", async () => {
    const user = userEvent.setup();
    vi.mocked(api.groups.toggleGroupPin).mockResolvedValue({
      data: { pinned: false },
      error: null,
    });
    await renderSidebar();
    await groupLink(/Fútbol/);

    await user.click(screen.getByRole("button", { name: "Options for Fútbol" }));
    await user.click(await screen.findByRole("menuitem", { name: "Unpin group" }));

    await waitFor(async () => expect(await section()).toHaveFocus());
    expect(await section()).toHaveTextContent("2");
  });

  it("leaves the focus alone when a search that unpinned a group closes", async () => {
    const user = userEvent.setup();
    vi.mocked(api.groups.toggleGroupPin).mockResolvedValue({
      data: { pinned: false },
      error: null,
    });
    await renderSidebar();
    await groupLink(/Fútbol/);
    const search = screen.getByRole("button", { name: "Search groups" });
    await user.click(search);
    await user.type(screen.getByRole("searchbox", { name: "Search groups" }), "fút");

    await user.click(screen.getByRole("button", { name: "Options for Fútbol" }));
    await user.click(await screen.findByRole("menuitem", { name: "Unpin group" }));
    await waitFor(() =>
      expect(screen.queryByRole("img", { name: "Pinned" })).not.toBeInTheDocument(),
    );
    await user.click(search);

    expect(await section()).toHaveTextContent("2");
    expect(search).toHaveFocus();
  });

  it("finds a settled group by name without opening the section", async () => {
    const user = userEvent.setup();
    await renderSidebar();
    await section();

    await user.click(screen.getByRole("button", { name: "Search groups" }));
    await user.type(screen.getByRole("searchbox", { name: "Search groups" }), "máncora");

    const list = screen.getByRole("list", { name: "Groups" });
    expect(within(list).getByRole("link", { name: /Casa en Máncora/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Settled groups/ })).not.toBeInTheDocument();
  });

  it("says so when every group is settled", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue({
      data: [groupSummary({ id: "g-even", name: "Casa en Máncora" })],
      error: null,
    });
    await renderSidebar();

    expect(await section()).toHaveTextContent("1");
    expect(screen.getByText("All your groups are settled")).toBeInTheDocument();
  });

  it("has no section when no group is settled", async () => {
    vi.mocked(api.groups.listGroups).mockResolvedValue({
      data: [groupSummary({ id: "g-owed", name: "Viaje a Cusco", userBalance: 36500 })],
      error: null,
    });
    await renderSidebar();
    await groupLink(/Viaje a Cusco/);

    expect(screen.queryByRole("button", { name: /Settled groups/ })).not.toBeInTheDocument();
  });
});

describe("Sidebar navigation", () => {
  it("counts on Inbox what is waiting on me", async () => {
    await renderSidebar();

    // One payment to confirm and one friend request.
    const inbox = await screen.findByRole("link", { name: /Inbox.*2 waiting/ });
    expect(inbox).toHaveAttribute("href", "/inbox");
  });

  it("drops the badge when nothing is waiting", async () => {
    const { queryClient } = await renderSidebar();
    await screen.findByRole("link", { name: /Inbox.*2 waiting/ });

    requests(0);
    vi.mocked(api.groups.getBalances).mockImplementation(async ({ groupId }) => ({
      data: inboxGroup(groupId, "Quiet").balances!,
      error: null,
    }));
    await act(() => queryClient.invalidateQueries());

    await waitFor(() =>
      expect(screen.getByRole("link", { name: /Inbox/ })).not.toHaveTextContent("waiting"),
    );
  });

  it("takes the brand name home, to the inbox", async () => {
    await renderSidebar();

    expect(await screen.findByRole("link", { name: "Rakoi" })).toHaveAttribute("href", "/inbox");
  });

  it("stops the badge at 99+", async () => {
    requests(119);
    await renderSidebar();

    expect(await screen.findByRole("link", { name: /Inbox.*120 waiting/ })).toHaveTextContent(
      "99+",
    );
  });

  it("shows the wallet net amount and marks it current on wallet pages", async () => {
    await renderSidebar("/wallet/bills");

    const wallet = await screen.findByRole("link", { name: /My wallet.*S\/\s2,080\.86/ });
    expect(wallet).toHaveAttribute("href", "/wallet");
    expect(wallet).toHaveAttribute("aria-current", "page");
  });

  it("shows each of the wallet's currencies on its own", async () => {
    // In the server's order.
    month.totals = [soles, { currency: "USD", totalIn: 0, totalOut: 1499 }];
    await renderSidebar();

    const wallet = await screen.findByRole("link", { name: /My wallet.*2,080\.86.*14\.99/ });
    expect(wallet).not.toHaveTextContent("9,999.99");
  });

  it("reaches every control with the keyboard", async () => {
    const user = userEvent.setup();
    await renderSidebar();
    await groupLink(/Viaje a Cusco/);

    const reached: string[] = [];
    for (let i = 0; i < 11; i += 1) {
      await user.tab();
      reached.push(document.activeElement?.getAttribute("aria-label") ?? "");
      reached[i] ||= document.activeElement?.textContent ?? "";
    }

    expect(reached[0]).toBe("Rakoi");
    expect(reached[1]).toBe("Account menu");
    expect(reached[2]).toBe("Add");
    expect(reached[3]).toMatch(/Inbox/);
    expect(reached[4]).toMatch(/My wallet/);
    expect(reached.slice(5, 8)).toEqual(["Search groups", "Join with a code", "New group"]);
    expect(reached[8]).toMatch(/Fútbol/);
    expect(reached[9]).toBe("Options for Fútbol");
    expect(reached[10]).toMatch(/Viaje a Cusco/);
  });
});

describe("Sidebar Add", () => {
  it.each(["/groups", "/groups/g-owe", "/wallet"])("opens the add sheet over %s", async (path) => {
    const user = userEvent.setup();
    const { router } = await renderSidebar(path);

    // The e2e specs add an expense through this button.
    const add = screen.getByTestId("add-expense");
    expect(add).toBe(screen.getByRole("button", { name: "Add" }));
    await user.click(add);

    await waitFor(() => expect(router.state.location.search).toEqual({ add: 1 }));
    expect(router.state.location.pathname).toBe(path);
  });
});

describe("Sidebar new and join group", () => {
  it("creates a group, keeps the analytics event and opens it", async () => {
    const user = userEvent.setup();
    vi.mocked(api.groups.createGroup).mockResolvedValue({
      data: { id: "g-new" } as never,
      error: null,
    });
    const { router } = await renderSidebar();

    await user.click(screen.getByTestId("create-group-trigger"));
    await user.type(await screen.findByTestId("group-name-input"), "  Asado  ");
    await user.click(screen.getByTestId("create-group-submit"));

    await waitFor(() => expect(router.state.location.pathname).toBe("/groups/g-new"));
    expect(api.groups.createGroup).toHaveBeenCalledWith({
      name: "Asado",
      description: undefined,
    });
    expect(track).toHaveBeenCalledWith("group_created");
  });

  it("reports a failed create", async () => {
    const user = userEvent.setup();
    vi.mocked(api.groups.createGroup).mockResolvedValue({
      data: null,
      error: { message: "Too many groups" },
    });
    await renderSidebar();

    await user.click(screen.getByTestId("create-group-trigger"));
    await user.type(await screen.findByTestId("group-name-input"), "Asado");
    await user.click(screen.getByTestId("create-group-submit"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too many groups"));
    expect(track).toHaveBeenCalledWith("group_create_failed");
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), { source: "create_group" });
  });

  it("joins with an invite code and keeps the analytics event", async () => {
    const user = userEvent.setup();
    vi.mocked(api.groups.joinGroup).mockResolvedValue({
      data: { groupId: "g-2", groupName: "Asado" },
      error: null,
    });
    await renderSidebar();

    await user.click(screen.getByRole("button", { name: "Join with a code" }));
    await user.type(await screen.findByLabelText("Invite code"), "abc12345");
    await user.click(screen.getByRole("button", { name: "Join" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Joined "Asado"'));
    expect(api.groups.joinGroup).toHaveBeenCalledWith({ inviteCode: "ABC12345" });
    expect(track).toHaveBeenCalledWith("group_joined");
  });

  it("reports a failed join once", async () => {
    const user = userEvent.setup();
    vi.mocked(api.groups.joinGroup).mockResolvedValue({
      data: null,
      error: { message: "Invalid code" },
    });
    await renderSidebar();

    await user.click(screen.getByRole("button", { name: "Join with a code" }));
    await user.type(await screen.findByLabelText("Invite code"), "nope");
    await user.click(screen.getByRole("button", { name: "Join" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid code"));
    expect(track).toHaveBeenCalledWith("group_join_failed");
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), { source: "join_group" });
  });
});

describe("Sidebar wallet month", () => {
  // 8 pm on New Year's Eve in Lima, already January where the server is.
  beforeEach(() => {
    vi.stubEnv("TZ", "America/Lima");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-01T01:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  // The month before is for the badge: its unpaid bills are still waiting.
  it.each([
    ["the server's until the page takes over", false, ["2026-12", "2027-01"]],
    ["the person's once it has", true, ["2026-11", "2026-12"]],
  ])("asks for %s", async (_, hydrated, asked) => {
    page.hydrated = hydrated;
    await renderSidebar();

    await waitFor(() =>
      expect((month.asked as { month: string }[]).map((input) => input.month).sort()).toEqual(
        asked,
      ),
    );
  });
});
