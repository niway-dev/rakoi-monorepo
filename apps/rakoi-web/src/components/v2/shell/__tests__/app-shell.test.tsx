import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: { listGroups: vi.fn() },
    notifications: { getUnreadCount: vi.fn() },
    friends: { listFriends: vi.fn(), listPendingRequests: vi.fn() },
  },
  orpc: {
    wallet: {
      getDashboard: {
        queryOptions: () => ({
          queryKey: ["wallet-dashboard"],
          queryFn: async () => ({ data: { netBalance: 0 }, error: null }),
        }),
      },
    },
  },
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn(), reset: vi.fn() }));
vi.mock("@/server-functions/set-theme", () => ({ setTheme: vi.fn() }));

import { toast } from "@rakoi/web-ui/v2";

import { AppToasters } from "@/components/app-toasters";
import { api } from "@/lib/api-client";
import { AppShell } from "../app-shell";
import { groupSummary, renderInRouter } from "./render-in-router";

const onFriendsChange = vi.fn();

function renderShell(path: string, friends?: "list" | "requests") {
  return renderInRouter(
    <AppShell
      user={{ name: "Andrea Salas", email: "andrea@example.com" }}
      theme="light"
      friends={friends}
      onFriendsChange={onFriendsChange}
    >
      <p>legacy screen</p>
    </AppShell>,
    path,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.groups.listGroups).mockResolvedValue({
    data: [groupSummary({ id: "g-1" })],
    error: null,
  });
  vi.mocked(api.notifications.getUnreadCount).mockResolvedValue({
    data: { count: 0 },
    error: null,
  });
  vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
  vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
    data: { received: [], sent: [] },
    error: null,
  });
});

describe("AppShell", () => {
  it("puts the screen in the main area, next to the sidebar", async () => {
    await renderShell("/groups/g-1");

    expect(screen.getByRole("main")).toHaveTextContent("legacy screen");
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
  });

  // The v2 page styles apply to the whole document once any element carries
  // data-ui="v2", which would restyle the Tailwind screens inside the shell.
  it("never turns on the document-wide v2 page styles", async () => {
    const user = userEvent.setup();
    await renderShell("/groups/g-1", "list");

    await screen.findByRole("dialog");
    expect(document.querySelector('[data-ui="v2"]')).toBeNull();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Open menu", hidden: true }));
    expect(document.querySelector('[data-ui="v2"]')).toBeNull();
  });

  it("opens the sidebar from the menu button and closes it on navigation", async () => {
    const user = userEvent.setup();
    const { router } = await renderShell("/groups/g-1");

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(menu).getByRole("link", { name: /Inbox/ }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/notifications"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  // The root layout mounts the toasters for every screen, in the shell or not.
  it("shows each toast once next to the app toasters", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    await renderInRouter(
      <>
        <AppShell
          user={{ name: "Andrea Salas", email: "andrea@example.com" }}
          theme="light"
          onFriendsChange={onFriendsChange}
        >
          <p>legacy screen</p>
        </AppShell>
        <AppToasters />
      </>,
      "/groups/g-1",
    );
    act(() => {
      toast.success("Group created");
    });

    expect(await screen.findAllByText("Group created")).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it("closes the menu with its close button", async () => {
    const user = userEvent.setup();
    await renderShell("/wallet");

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByRole("button", { name: "Close menu" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  // On a phone the group list is the home screen itself, so it needs no menu.
  it("has no menu button on the group list", async () => {
    await renderShell("/groups");

    expect(screen.queryByRole("button", { name: "Open menu" })).not.toBeInTheDocument();
  });

  it("shows Friends when asked and reports closing it", async () => {
    const user = userEvent.setup();
    await renderShell("/groups", "list");

    expect(await screen.findByRole("dialog", { name: "Friends" })).toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(onFriendsChange).toHaveBeenCalledWith(undefined);
  });

  it("asks for Friends from the account menu", async () => {
    const user = userEvent.setup();
    await renderShell("/groups");

    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await user.click(await screen.findByRole("menuitem", { name: "Friends" }));

    expect(onFriendsChange).toHaveBeenCalledWith("list");
  });
});
