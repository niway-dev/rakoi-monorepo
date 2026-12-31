import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    params,
    ...rest
  }: { children: React.ReactNode; to: string; params?: { groupId?: string } } & Record<
    string,
    unknown
  >) => (
    <a
      href={to.replace("$groupId", params?.groupId ?? "$groupId")}
      {...(rest as Record<string, string>)}
    >
      {children}
    </a>
  ),
  useNavigate: () => navigate,
  createFileRoute: () => () => ({
    useParams: () => ({ inviteCode: "ABC123" }),
  }),
}));

const getGroupByInviteCode = vi.fn();
const joinGroup = vi.fn();
vi.mock("@/lib/api-client", () => ({
  api: {
    groups: {
      getGroupByInviteCode: (...a: unknown[]) => getGroupByInviteCode(...a),
      joinGroup: (...a: unknown[]) => joinGroup(...a),
    },
  },
  createServerApi: () => ({
    groups: {
      getGroupByInviteCode: (...a: unknown[]) => getGroupByInviteCode(...a),
      joinGroup: (...a: unknown[]) => joinGroup(...a),
    },
  }),
}));
vi.mock("@/lib/analytics", () => ({
  track: vi.fn(),
  captureException: vi.fn(),
}));
vi.mock("@rakoi/web-ui/v2", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui/v2")>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { toast } from "@rakoi/web-ui/v2";
import { captureException, track } from "@/lib/analytics";
import { JoinPage } from "../../routes/_authenticated/join/$inviteCode";

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  getGroupByInviteCode.mockReset();
  joinGroup.mockReset();
  navigate.mockReset();
  vi.mocked(track).mockClear();
  vi.mocked(captureException).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe("JoinPage", () => {
  it("renders alreadyMember key when status is active", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: {
          id: "g1",
          name: "Trip",
          description: null,
          memberCount: 5,
          currencyCode: "PEN",
        },
        userMembershipStatus: "active",
        offlineMembers: [],
      },
      error: null,
    });
    wrap(<JoinPage />);
    // "alreadyMember" → raw key "alreadyMember" (not in I18N_KEY_MAP)
    await waitFor(() => expect(screen.getByText("alreadyMember")).toBeInTheDocument());
  });

  it("renders welcomeBack key when status is left", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: {
          id: "g1",
          name: "Trip",
          description: null,
          memberCount: 5,
          currencyCode: "PEN",
        },
        userMembershipStatus: "left",
        offlineMembers: [],
      },
      error: null,
    });
    wrap(<JoinPage />);
    // "welcomeBack" → "Welcome Back" in I18N_KEY_MAP
    await waitFor(() => expect(screen.getByText(/Welcome Back/i)).toBeInTheDocument());
  });

  it("renders the picker when status is none and offlineMembers exist", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: {
          id: "g1",
          name: "Trip",
          description: null,
          memberCount: 5,
          currencyCode: "PEN",
        },
        userMembershipStatus: "none",
        offlineMembers: [
          { id: "m1", displayName: "newton" },
          { id: "m2", displayName: "jp" },
        ],
      },
      error: null,
    });
    wrap(<JoinPage />);
    // "whoAreYou" → raw key (mock ignores interpolation params)
    await waitFor(() => expect(screen.getByText("whoAreYou")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /newton/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /jp/i })).toBeInTheDocument();
    // "notInList" → raw key "notInList"
    expect(screen.getByRole("button", { name: /notInList/i })).toBeInTheDocument();
  });

  it("renders single join CTA when status none and no offline members", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: {
          id: "g1",
          name: "Trip",
          description: null,
          memberCount: 5,
          currencyCode: "PEN",
        },
        userMembershipStatus: "none",
        offlineMembers: [],
      },
      error: null,
    });
    wrap(<JoinPage />);
    // "join" → raw key "join"
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^join$/i })).toBeInTheDocument(),
    );
  });

  // The sidebar on the next screen has to list the new group.
  it("refreshes the group list after joining", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: { id: "g1", name: "Trip", description: null, memberCount: 5, currencyCode: "PEN" },
        userMembershipStatus: "none",
        offlineMembers: [],
      },
      error: null,
    });
    joinGroup.mockResolvedValue({ data: { groupId: "g1" }, error: null });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(["groups", "list"], { data: [], error: null });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={qc}>
        <JoinPage />
      </QueryClientProvider>,
    );

    await user.click(await screen.findByRole("button", { name: /^join$/i }));

    await waitFor(() => expect(qc.getQueryState(["groups", "list"])?.isInvalidated).toBe(true));
  });

  it("requires a confirmation step before claiming", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: {
        group: {
          id: "g1",
          name: "Trip",
          description: null,
          memberCount: 5,
          currencyCode: "PEN",
        },
        userMembershipStatus: "none",
        offlineMembers: [{ id: "m1", displayName: "newton" }],
      },
      error: null,
    });
    joinGroup.mockResolvedValue({ data: { groupId: "g1" }, error: null });
    wrap(<JoinPage />);
    const user = userEvent.setup();

    await waitFor(() => screen.getByRole("button", { name: /newton/i }));
    await user.click(screen.getByRole("button", { name: /newton/i }));
    // "confirmClaim" → raw key "confirmClaim" (mock ignores params)
    expect(screen.getByText("confirmClaim")).toBeInTheDocument();
    expect(joinGroup).not.toHaveBeenCalled();

    // "confirm" → "Confirm" in I18N_KEY_MAP
    await user.click(screen.getByRole("button", { name: /^Confirm$/i }));
    expect(joinGroup).toHaveBeenCalledWith({
      inviteCode: "ABC123",
      claimMemberId: "m1",
    });
  });

  it("renders error state when invite code is invalid", async () => {
    getGroupByInviteCode.mockResolvedValue({
      data: null,
      error: { message: "Invite code not found" },
    });
    wrap(<JoinPage />);
    // "invalidLink" → raw key "invalidLink"
    await waitFor(() => expect(screen.getByText("invalidLink")).toBeInTheDocument());
  });
});

const preview = (
  userMembershipStatus: "active" | "left" | "none",
  offlineMembers: Array<{ id: string; displayName: string }> = [],
) => ({
  data: {
    group: { id: "g1", name: "Trip", description: "Cusco", memberCount: 1, currencyCode: "PEN" },
    userMembershipStatus,
    offlineMembers,
  },
  error: null,
});

describe("JoinPage as a v2 screen", () => {
  it("is a v2 screen headed by the group name", async () => {
    getGroupByInviteCode.mockResolvedValue(preview("none"));
    const { container } = wrap(<JoinPage />);
    expect(await screen.findByRole("heading", { level: 1, name: "Trip" })).toBeInTheDocument();
    expect(container.querySelector('[data-ui="v2"]')).not.toBeNull();
    expect(screen.getByText("Cusco")).toBeInTheDocument();
    expect(screen.getByText("1 member")).toBeInTheDocument();
  });

  it("links a member to the group with one control", async () => {
    getGroupByInviteCode.mockResolvedValue(preview("active"));
    wrap(<JoinPage />);
    expect(await screen.findByRole("link", { name: "goToGroup" })).toHaveAttribute(
      "href",
      "/groups/g1",
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("tracks the view and the join, then opens the group", async () => {
    getGroupByInviteCode.mockResolvedValue(preview("none"));
    joinGroup.mockResolvedValue({ data: { groupId: "g1", groupName: "Trip" }, error: null });
    wrap(<JoinPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^join$/i }));

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: "/groups/$groupId",
        params: { groupId: "g1" },
      }),
    );
    expect(track).toHaveBeenCalledWith("invite_link_viewed", {
      membershipStatus: "none",
      offlineCount: 0,
    });
    expect(track).toHaveBeenCalledWith("group_joined_via_link");
  });

  it.each([/newton/i, /notInList/i])("goes back to the list when %s is cancelled", async (name) => {
    getGroupByInviteCode.mockResolvedValue(preview("none", [{ id: "m1", displayName: "newton" }]));
    wrap(<JoinPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: /newton/i })).toBeInTheDocument();
    expect(joinGroup).not.toHaveBeenCalled();
  });

  it("reports a failed join on the page, in a toast and to analytics", async () => {
    getGroupByInviteCode.mockResolvedValue(preview("left"));
    joinGroup.mockResolvedValue({ data: null, error: { message: "Invite limit reached" } });
    wrap(<JoinPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "rejoin" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("joinFailed");
    expect(toast.error).toHaveBeenCalledWith("joinFailed");
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), { source: "join_group" });
    expect(navigate).not.toHaveBeenCalled();
  });
});
