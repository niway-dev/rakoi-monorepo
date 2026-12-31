import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn() }));
vi.mock("@rakoi/web-ui/v2", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@rakoi/web-ui/v2")>();
  return { ...actual, toast: { success: vi.fn(), error: vi.fn() } };
});

import { toast } from "@rakoi/web-ui/v2";
import { api } from "@/lib/api-client";
import { captureException } from "@/lib/analytics";
import { FriendsPanel } from "../friends-panel";

const diego = { userId: "u-d", name: "Diego Rojas", email: "diego@example.com", image: null };
const request = {
  friendshipId: "f-1",
  userId: "u-a",
  name: "Ana Quispe",
  email: "ana@example.com",
  image: null,
  createdAt: "2026-12-30T00:00:00.000Z",
};

function renderPanel(initialTab?: "list" | "requests") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <FriendsPanel initialTab={initialTab} />
    </QueryClientProvider>,
  );
}

async function search(value: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("tab", { name: /search/i }));
  await user.type(screen.getByRole("textbox"), `${value}{Enter}`);
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [diego], error: null });
  vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
    data: { received: [request], sent: [] },
    error: null,
  });
});

describe("FriendsPanel", () => {
  it("lists friends", async () => {
    renderPanel();

    expect(await screen.findByText("Diego Rojas")).toBeInTheDocument();
    expect(screen.getByText("diego@example.com")).toBeInTheDocument();
  });

  it("says when there are none", async () => {
    vi.mocked(api.friends.listFriends).mockResolvedValue({ data: [], error: null });
    renderPanel();

    expect(await screen.findByText("empty")).toBeInTheDocument();
  });

  it("counts pending requests on their tab", async () => {
    renderPanel();

    expect(await screen.findByRole("tab", { name: /requests.*1/ })).toBeInTheDocument();
  });

  it("asks for a full email before searching", async () => {
    renderPanel();

    await search("diego");

    expect(toast.error).toHaveBeenCalledWith("invalidEmail");
    expect(api.friends.searchUsers).not.toHaveBeenCalled();
  });

  it("sends a request to a found person", async () => {
    vi.mocked(api.friends.searchUsers).mockResolvedValue({
      data: [{ userId: "u-m", name: "Mateo Paz", email: "mateo@example.com", image: null }],
      error: null,
    });
    vi.mocked(api.friends.sendFriendRequest).mockResolvedValue({ data: {}, error: null } as never);
    renderPanel();

    const user = await search("mateo@example.com");
    await user.click(await screen.findByRole("button", { name: /add/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("requestSent"));
    expect(vi.mocked(api.friends.sendFriendRequest).mock.calls[0]![0]).toEqual({
      addresseeId: "u-m",
    });
  });

  it("reports a request that fails to send", async () => {
    vi.mocked(api.friends.searchUsers).mockResolvedValue({
      data: [{ userId: "u-m", name: "Mateo Paz", email: "mateo@example.com", image: null }],
      error: null,
    });
    vi.mocked(api.friends.sendFriendRequest).mockRejectedValue(new Error("nope"));
    renderPanel();

    const user = await search("mateo@example.com");
    await user.click(await screen.findByRole("button", { name: /add/i }));

    await waitFor(() =>
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
        source: "send_friend_request",
      }),
    );
    expect(toast.error).toHaveBeenCalledWith("requestSendFailed");
  });

  it.each([
    ["accept", "acceptFriendRequest", "accepted"],
    ["reject", "rejectFriendRequest", "rejected"],
  ] as const)("can %s a request", async (action, call, message) => {
    vi.mocked(api.friends[call]).mockResolvedValue({ data: {}, error: null } as never);
    const user = userEvent.setup();
    renderPanel("requests");

    await user.click(await screen.findByRole("button", { name: `${action} Ana Quispe` }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(message));
    expect(vi.mocked(api.friends[call]).mock.calls[0]![0]).toEqual({ friendshipId: "f-1" });
  });

  it.each([
    ["accept", "acceptFriendRequest", "accept_friend_request", "acceptFailed"],
    ["reject", "rejectFriendRequest", "reject_friend_request", "rejectFailed"],
  ] as const)("reports a failed %s", async (action, call, source, message) => {
    vi.mocked(api.friends[call]).mockRejectedValue(new Error("nope"));
    const user = userEvent.setup();
    renderPanel("requests");

    await user.click(await screen.findByRole("button", { name: `${action} Ana Quispe` }));

    await waitFor(() =>
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), { source }),
    );
    expect(toast.error).toHaveBeenCalledWith(message);
  });

  it("shows sent requests as pending", async () => {
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: {
        received: [],
        sent: [{ friendshipId: "f-2", userId: "u-j", name: "José", createdAt: request.createdAt }],
      },
      error: null,
    });
    renderPanel("requests");

    expect(await screen.findByText("José")).toBeInTheDocument();
    expect(screen.getByText("pending")).toBeInTheDocument();
  });

  it("searches for the email without the spaces around it", async () => {
    vi.mocked(api.friends.searchUsers).mockResolvedValue({ data: [], error: null });
    renderPanel();

    await search("  mateo@example.com ");

    await waitFor(() => expect(api.friends.searchUsers).toHaveBeenCalled());
    expect(vi.mocked(api.friends.searchUsers).mock.calls[0]![0]).toEqual({
      query: "mateo@example.com",
    });
  });

  it("says when the friends list fails to load", async () => {
    vi.mocked(api.friends.listFriends).mockRejectedValue(new Error("nope"));
    renderPanel();

    expect(await screen.findByText("loadFailed")).toBeInTheDocument();
  });

  it("says when there are no requests", async () => {
    vi.mocked(api.friends.listPendingRequests).mockResolvedValue({
      data: { received: [], sent: [] },
      error: null,
    });
    renderPanel("requests");

    expect(await screen.findByText("noRequests")).toBeInTheDocument();
  });

  it("says when the requests fail to load", async () => {
    vi.mocked(api.friends.listPendingRequests).mockRejectedValue(new Error("nope"));
    renderPanel("requests");

    expect(await screen.findByText("loadRequestsFailed")).toBeInTheDocument();
  });
});
