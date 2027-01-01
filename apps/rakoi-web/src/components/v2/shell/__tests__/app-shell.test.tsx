import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: { listGroups: vi.fn(), getBalances: vi.fn() },
    friends: { listFriends: vi.fn(), listPendingRequests: vi.fn() },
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
vi.mock("@/server-functions/set-theme", () => ({ setTheme: vi.fn() }));

import { toast } from "@rakoi/web-ui/v2";

import { AppToasters } from "@/components/app-toasters";
import { api } from "@/lib/api-client";
import { inboxGroup } from "../../inbox/__tests__/fixtures";
import { AppShell } from "../app-shell";
import type { FriendsTab } from "../types";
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

/** The shell with the Friends tab held in state, as the layout route holds it. */
function StatefulShell() {
  const [friends, setFriends] = useState<FriendsTab | undefined>();
  return (
    <AppShell
      user={{ name: "Andrea Salas", email: "andrea@example.com" }}
      theme="light"
      friends={friends}
      onFriendsChange={setFriends}
    >
      <p>legacy screen</p>
    </AppShell>
  );
}

// Here, so a failing assertion cannot leak a stubbed global into the next test.
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "getAnimations");
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.groups.listGroups).mockResolvedValue({
    data: [groupSummary({ id: "g-1" })],
    error: null,
  });
  vi.mocked(api.groups.getBalances).mockResolvedValue({
    data: inboxGroup("g-1", "Quiet").balances!,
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
    await renderInRouter(<StatefulShell />, "/groups/g-1");

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    expect(document.querySelector('[data-ui="v2"]')).toBeNull();

    await user.click(within(menu).getByRole("button", { name: "Account menu" }));
    await user.click(await screen.findByRole("menuitem", { name: "Friends" }));
    await screen.findByRole("dialog", { name: "Friends" });
    expect(document.querySelector('[data-ui="v2"]')).toBeNull();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.querySelector('[data-ui="v2"]')).toBeNull();
  });

  it("returns to the account button when Friends, opened from the sidebar, closes", async () => {
    const user = userEvent.setup();
    await renderInRouter(<StatefulShell />, "/groups/g-1");
    const account = screen.getByRole("button", { name: "Account menu" });

    await user.click(account);
    await user.click(await screen.findByRole("menuitem", { name: "Friends" }));
    await screen.findByRole("dialog", { name: "Friends" });
    await user.keyboard("{Escape}");

    await waitFor(() => expect(account).toHaveFocus());
  });

  it("keeps the open tab while the Friends sheet slides out", async () => {
    // An animation that never ends keeps the closing sheet on screen.
    Element.prototype.getAnimations = () =>
      [{ finished: new Promise(() => {}), pending: true, playState: "running" }] as never;
    const user = userEvent.setup();
    function Closing() {
      const [friends, setFriends] = useState<FriendsTab | undefined>("requests");
      return (
        <AppShell
          user={{ name: "Andrea Salas", email: "andrea@example.com" }}
          theme="light"
          friends={friends}
          onFriendsChange={setFriends}
        >
          <p>legacy screen</p>
        </AppShell>
      );
    }
    await renderInRouter(<Closing />, "/groups/g-1");
    await screen.findByRole("dialog", { name: "Friends" });
    await user.keyboard("{Escape}");

    await waitFor(() => expect(document.querySelector("[data-ending-style]")).not.toBeNull());
    expect(screen.getByRole("tab", { name: /requests/, hidden: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it.each([
    ["the open group", "/groups/g-1", /Viaje a Cusco/],
    ["Inbox on the inbox", "/inbox", /Inbox/],
    ["My wallet on the wallet", "/wallet", /My wallet/],
  ])("closes the menu when picking %s", async (_case, path, name) => {
    const user = userEvent.setup();
    await renderShell(path);

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(await within(menu).findByRole("link", { name }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  // The sheet opens over the same path, so nothing else would close the menu.
  it("closes the menu when Add opens its sheet", async () => {
    const user = userEvent.setup();
    await renderShell("/wallet");

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(menu).getByRole("button", { name: "Add" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the menu open for actions that do not navigate", async () => {
    const user = userEvent.setup();
    await renderShell("/wallet");

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(menu).getByRole("button", { name: "Search groups" }));

    expect(screen.getByRole("dialog", { name: "Menu" })).toBeInTheDocument();
  });

  it("opens the sidebar from the menu button and closes it on navigation", async () => {
    const user = userEvent.setup();
    const { router } = await renderShell("/groups/g-1");

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(menu).getByRole("link", { name: /Inbox/ }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/inbox"));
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
  });

  it("closes the menu with its close button", async () => {
    const user = userEvent.setup();
    await renderShell("/wallet");

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByRole("button", { name: "Close menu" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("takes the brand name in the top bar to the inbox", async () => {
    await renderShell("/wallet");

    const bar = within(screen.getByRole("banner"));
    expect(bar.getByRole("link", { name: "Rakoi" })).toHaveAttribute("href", "/inbox");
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
