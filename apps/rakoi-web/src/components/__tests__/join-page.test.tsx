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
  it("renders 'Ya eres miembro' when status is active", async () => {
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
    await waitFor(() => expect(screen.getByText(/ya eres miembro/i)).toBeInTheDocument());
  });

  it("renders 'Bienvenido de vuelta' when status is left", async () => {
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
    await waitFor(() => expect(screen.getByText(/bienvenido de vuelta/i)).toBeInTheDocument());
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
    await waitFor(() => expect(screen.getByText(/quién eres/i)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /newton/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /jp/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /no estoy en la lista/i })).toBeInTheDocument();
  });

  it("renders single 'Unirme al grupo' CTA when status none and no offline members", async () => {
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
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /unirme al grupo/i })).toBeInTheDocument(),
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
    expect(
      screen.getByText(
        (_, el) => el?.tagName === "P" && /confirmas que eres newton/i.test(el.textContent ?? ""),
      ),
    ).toBeInTheDocument();
    expect(joinGroup).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /confirmar/i }));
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
    await waitFor(() => expect(screen.getByText(/no válido o expirado/i)).toBeInTheDocument());
  });
});
