import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

vi.mock("@/lib/api-client", () => ({
  api: {
    friends: {
      listFriends: vi.fn(),
      listPendingRequests: vi.fn(),
      searchUsers: vi.fn(),
      sendFriendRequest: vi.fn(),
      acceptFriendRequest: vi.fn(),
      rejectFriendRequest: vi.fn(),
    },
  },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn() }));

import { api } from "@/lib/api-client";
import { toast } from "sonner";
// FriendsPage will be exported from the route file after i18n extraction.
import { FriendsPage } from "../index";

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function openSearchTab() {
  const searchTabBtn = screen
    .getAllByRole("button")
    .find((b) => /search/i.test(b.textContent ?? ""));
  fireEvent.click(searchTabBtn!);
}

function submitSearch(value: string) {
  openSearchTab();
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value } });
  fireEvent.submit(input.closest("form")!);
}

describe("FriendsPage", () => {
  it("renders the title via i18n key (title → 'Friends' in key map)", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: { received: [], sent: [] },
      error: null,
    });

    renderWithQuery(<FriendsPage />);

    // "title" not in I18N_KEY_MAP → raw key "title"
    expect(screen.getByRole("heading", { name: /^title$/i })).toBeInTheDocument();
  });

  it("renders tab labels via i18n keys", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: { received: [], sent: [] },
      error: null,
    });

    renderWithQuery(<FriendsPage />);

    // friends tab: t("title") → raw key "title" (not in I18N_KEY_MAP)
    // search tab: tCommon("search") → "Search" (in I18N_KEY_MAP)
    // requests tab: t("requests") → raw key "requests"
    const allButtons = screen.getAllByRole("button");
    const texts = allButtons.map((b) => b.textContent ?? "");
    expect(texts.some((t) => /title/i.test(t))).toBe(true);
    expect(texts.some((t) => /search/i.test(t))).toBe(true);
    expect(texts.some((t) => /requests/i.test(t))).toBe(true);
  });

  it("shows empty state keys when friends list is empty", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: { received: [], sent: [] },
      error: null,
    });

    renderWithQuery(<FriendsPage />);

    await waitFor(() => {
      // "empty" → raw key "empty"
      expect(screen.getByText("empty")).toBeInTheDocument();
      // "emptyDesc" → raw key "emptyDesc"
      expect(screen.getByText("emptyDesc")).toBeInTheDocument();
    });
  });

  it("shows loadFailed key when friends query errors", async () => {
    vi.mocked(api.friends.listFriends).mockRejectedValue(new Error("Network error"));
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: { received: [], sent: [] },
      error: null,
    });

    renderWithQuery(<FriendsPage />);

    await waitFor(() => {
      // "loadFailed" → raw key "loadFailed"
      expect(screen.getByText("loadFailed")).toBeInTheDocument();
    });
  });

  it("does not search for a name and shows the invalidEmail toast", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: { received: [], sent: [] },
      error: null,
    });

    renderWithQuery(<FriendsPage />);
    submitSearch("Bob");

    // "invalidEmail" → raw key "invalidEmail"
    expect(vi.mocked(toast.error)).toHaveBeenCalledWith("invalidEmail");
    expect(vi.mocked(api.friends.searchUsers)).not.toHaveBeenCalled();
  });

  it("searches for a trimmed email from the search button", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: { received: [], sent: [] },
      error: null,
    });
    vi.mocked(api.friends.searchUsers).mockResolvedValue({ data: [], error: null });

    renderWithQuery(<FriendsPage />);
    openSearchTab();

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "  bob@example.com  " } });
    // Click the button itself: submitting the form directly would skip its disabled state.
    fireEvent.click(input.closest("form")!.querySelector('button[type="submit"]')!);

    await waitFor(() =>
      expect(vi.mocked(api.friends.searchUsers)).toHaveBeenCalledWith({
        query: "bob@example.com",
      }),
    );
    expect(vi.mocked(toast.error)).not.toHaveBeenCalled();
  });

  it("shows requestSent key as toast on successful friend request", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: { received: [], sent: [] },
      error: null,
    });
    vi.mocked(api.friends.searchUsers).mockResolvedValue({
      data: [{ userId: "u99", name: "Bob", email: "bob@example.com", image: null }],
      error: null,
    });
    vi.mocked(api.friends.sendFriendRequest).mockResolvedValue({ data: { id: "f1" }, error: null });

    renderWithQuery(<FriendsPage />);
    submitSearch("bob@example.com");

    await waitFor(() => expect(screen.getByText("Bob")).toBeInTheDocument());

    // "add" → "Add" via I18N_KEY_MAP
    const addBtn = screen.getByRole("button", { name: /^Add$/i });
    fireEvent.click(addBtn);

    await waitFor(() => {
      // "requestSent" → raw key "requestSent"
      expect(vi.mocked(toast.success)).toHaveBeenCalledWith("requestSent");
    });
  });
});

describe("RequestsTab", () => {
  it("shows noRequests key when requests list is empty", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: { received: [], sent: [] },
      error: null,
    });

    renderWithQuery(<FriendsPage />);

    const allButtons = screen.getAllByRole("button");
    const requestsBtn = allButtons.find((b) => /requests/i.test(b.textContent ?? ""));
    fireEvent.click(requestsBtn!);

    await waitFor(() => {
      // "noRequests" → raw key "noRequests"
      expect(screen.getByText("noRequests")).toBeInTheDocument();
    });
  });

  it("shows loadRequestsFailed key when requests query errors", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockRejectedValue(new Error("err"));

    renderWithQuery(<FriendsPage />);

    const allButtons = screen.getAllByRole("button");
    const requestsBtn = allButtons.find((b) => /requests/i.test(b.textContent ?? ""));
    fireEvent.click(requestsBtn!);

    await waitFor(() => {
      // "loadRequestsFailed" → raw key "loadRequestsFailed"
      expect(screen.getByText("loadRequestsFailed")).toBeInTheDocument();
    });
  });

  it("shows accepted key as toast on accept friend request", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: {
        received: [
          {
            friendshipId: "f1",
            userId: "u1",
            name: "Alice",
            email: "alice@x.com",
            image: null,
            createdAt: new Date().toISOString(),
          },
        ],
        sent: [],
      },
      error: null,
    });
    vi.mocked(api.friends.acceptFriendRequest).mockResolvedValue({
      data: { accepted: true },
      error: null,
    });

    renderWithQuery(<FriendsPage />);

    const allButtons = screen.getAllByRole("button");
    const requestsBtn = allButtons.find((b) => /requests/i.test(b.textContent ?? ""));
    fireEvent.click(requestsBtn!);

    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());

    // accept button has title t("accept") → raw key "accept"
    const acceptBtn = screen.getByTitle("accept");
    fireEvent.click(acceptBtn);

    await waitFor(() => {
      // "accepted" → raw key "accepted"
      expect(vi.mocked(toast.success)).toHaveBeenCalledWith("accepted");
    });
  });

  it("shows sent section with pending key when there are sent requests", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: {
        received: [],
        sent: [
          { friendshipId: "f2", userId: "u2", name: "Carol", createdAt: new Date().toISOString() },
        ],
      },
      error: null,
    });

    renderWithQuery(<FriendsPage />);

    const allButtons = screen.getAllByRole("button");
    const requestsBtn = allButtons.find((b) => /requests/i.test(b.textContent ?? ""));
    fireEvent.click(requestsBtn!);

    await waitFor(() => {
      // "sent" → raw key "sent"
      expect(screen.getByText("sent")).toBeInTheDocument();
      // "pending" → raw key "pending"
      expect(screen.getByText("pending")).toBeInTheDocument();
      expect(screen.getByText("Carol")).toBeInTheDocument();
    });
  });
});
