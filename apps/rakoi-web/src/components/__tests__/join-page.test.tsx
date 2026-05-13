import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...rest }: { children: React.ReactNode } & Record<string, unknown>) => (
    <a {...(rest as Record<string, string>)}>{children}</a>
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

import { JoinPage } from "../../routes/_authenticated/join/$inviteCode";

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  getGroupByInviteCode.mockReset();
  joinGroup.mockReset();
  navigate.mockReset();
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
