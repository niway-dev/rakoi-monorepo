import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

const addOfflineMember = vi.fn();
const removeGroupMember = vi.fn();
vi.mock("@/lib/api-client", () => ({
  api: {
    groups: {
      addOfflineMember: (...a: unknown[]) => addOfflineMember(...a),
      removeGroupMember: (...a: unknown[]) => removeGroupMember(...a),
    },
  },
  createServerApi: () => ({
    groups: {
      addOfflineMember: (...a: unknown[]) => addOfflineMember(...a),
      removeGroupMember: (...a: unknown[]) => removeGroupMember(...a),
    },
  }),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { MembersDrawer } from "../members-drawer";

const baseMembers = [
  {
    id: "self",
    groupId: "g1",
    userId: "u1",
    displayName: "Me",
    role: "admin",
    isOffline: false,
    email: "me@x.com",
    balance: 0,
  },
  {
    id: "off1",
    groupId: "g1",
    userId: null,
    displayName: "newton",
    role: "member",
    isOffline: true,
    email: null,
    balance: 0,
  },
];

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  addOfflineMember.mockReset();
  removeGroupMember.mockReset();
});

describe("<MembersDrawer />", () => {
  it("does not render Claim, share-summary, invite-link, privacy, join-requests, or add-by-email sections", () => {
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin
        onClose={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: /claim/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/share summary/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/invite link/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/privacy/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/pending requests/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
  });

  it("renders the add-offline form for non-admin members", () => {
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin={false}
        onClose={() => {}}
      />,
    );
    expect(screen.getByPlaceholderText(/namePlaceholder|name/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add/i })).toBeInTheDocument();
  });

  it("calls addOfflineMember when the Agregar button is clicked", async () => {
    addOfflineMember.mockResolvedValue({ data: { id: "new" }, error: null });
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin={false}
        onClose={() => {}}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText(/namePlaceholder|name/i), "Pedro");
    await user.click(screen.getByRole("button", { name: /add/i }));
    await waitFor(() =>
      expect(addOfflineMember).toHaveBeenCalledWith({
        groupId: "g1",
        displayName: "Pedro",
      }),
    );
  });
});

describe("<MembersDrawer /> — visual differentiation", () => {
  it("marks offline members differently from registered members (e.g. badge, label, or style)", () => {
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        onClose={() => {}}
      />,
    );
    // Offline member "newton" should have an "offline" badge
    expect(screen.getByText("offline")).toBeInTheDocument();
    // Registered member "Me" (self) should NOT have the offline badge
    // There is only one "offline" badge in the list
    expect(screen.getAllByText("offline")).toHaveLength(1);
  });
});

describe("<MembersDrawer /> — remove flow", () => {
  it("renders a remove/delete button for admin users (for other members)", () => {
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin
        onClose={() => {}}
      />,
    );
    // "Acciones" button appears for members who are not the current user
    expect(screen.getByRole("button", { name: /acciones/i })).toBeInTheDocument();
  });

  it("does NOT render a remove button for the current user's own row", () => {
    // currentMemberId matches all members — use a single-member list of self only
    wrap(
      <MembersDrawer
        members={[baseMembers[0]] as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin
        onClose={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: /acciones/i })).not.toBeInTheDocument();
  });

  it("calls removeGroupMember with correct memberId after confirmation", async () => {
    removeGroupMember.mockResolvedValue({ data: {}, error: null });
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin
        onClose={() => {}}
      />,
    );
    const user = userEvent.setup();
    // Open the action menu for the offline member
    await user.click(screen.getByRole("button", { name: /acciones/i }));
    // Click "Remove" in the dropdown — this closes the menu and opens ConfirmDialog
    await user.click(screen.getByRole("button", { name: /remove/i }));
    // Click the "Remove" confirm button inside the ConfirmDialog
    await user.click(await screen.findByRole("button", { name: /remove/i }));
    await waitFor(() =>
      expect(removeGroupMember).toHaveBeenCalledWith({
        groupId: "g1",
        memberId: "off1",
      }),
    );
  });

  it("shows toast.error when removeGroupMember rejects", async () => {
    removeGroupMember.mockRejectedValue(new Error("Network failure"));
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        isAdmin
        onClose={() => {}}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /acciones/i }));
    // Click "Remove" in the dropdown — opens ConfirmDialog
    await user.click(screen.getByRole("button", { name: /remove/i }));
    // Confirm in the dialog
    await user.click(await screen.findByRole("button", { name: /remove/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });
});

describe("<MembersDrawer /> — add offline — success/error paths", () => {
  it("shows toast.success and clears the input after a successful add", async () => {
    addOfflineMember.mockResolvedValue({ data: { id: "new2" }, error: null });
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        onClose={() => {}}
      />,
    );
    const user = userEvent.setup();
    const input = screen.getByPlaceholderText(/namePlaceholder|name/i);
    await user.type(input, "Ana");
    await user.click(screen.getByRole("button", { name: /add/i }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    // Input should be cleared after success
    expect(input).toHaveValue("");
  });

  it("shows toast.error when addOfflineMember returns an error and keeps form open", async () => {
    addOfflineMember.mockResolvedValue({ data: null, error: { message: "Failed" } });
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        onClose={() => {}}
      />,
    );
    const user = userEvent.setup();
    const input = screen.getByPlaceholderText(/namePlaceholder|name/i);
    await user.type(input, "Carlos");
    await user.click(screen.getByRole("button", { name: /add/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Failed"));
    // Input should NOT be cleared — form stays open for correction
    expect(input).toHaveValue("Carlos");
  });

  it("does not call addOfflineMember when the name input is empty", async () => {
    wrap(
      <MembersDrawer
        members={baseMembers as never}
        currencyCode="PEN"
        currentMemberId="self"
        groupId="g1"
        groupName="Trip"
        onClose={() => {}}
      />,
    );
    const user = userEvent.setup();
    // Button is disabled when input is empty — clicking it should have no effect
    await user.click(screen.getByRole("button", { name: /add/i }));
    expect(addOfflineMember).not.toHaveBeenCalled();
  });
});

describe("<MembersDrawer /> — member list", () => {
  it("renders the display name of each member in the list", () => {
    const members = [
      ...baseMembers,
      {
        id: "reg2",
        groupId: "g1",
        userId: "u2",
        displayName: "Laura",
        role: "member",
        isOffline: false,
        email: "laura@x.com",
        balance: 100,
      },
    ];
    wrap(
      <MembersDrawer
        members={members as never}
        currencyCode="PEN"
        currentMemberId="other-user"
        groupId="g1"
        groupName="Trip"
        onClose={() => {}}
      />,
    );
    // All display names should appear
    expect(screen.getByText("Me")).toBeInTheDocument();
    expect(screen.getByText("newton")).toBeInTheDocument();
    expect(screen.getByText("Laura")).toBeInTheDocument();
  });
});
