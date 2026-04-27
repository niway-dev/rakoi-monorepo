import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

const addOfflineMember = vi.fn();
const removeGroupMember = vi.fn();
vi.mock("@/server-functions/add-offline-member", () => ({
  addOfflineMember: (...a: unknown[]) => addOfflineMember(...a),
}));
vi.mock("@/server-functions/remove-group-member", () => ({
  removeGroupMember: (...a: unknown[]) => removeGroupMember(...a),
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
    inviteToken: null,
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
    inviteToken: null,
    email: null,
    balance: 0,
  },
];

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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
    expect(screen.getByPlaceholderText(/nombre/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /agregar/i })).toBeInTheDocument();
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
    await user.type(screen.getByPlaceholderText(/nombre/i), "Pedro");
    await user.click(screen.getByRole("button", { name: /agregar/i }));
    await waitFor(() =>
      expect(addOfflineMember).toHaveBeenCalledWith({
        data: { groupId: "g1", displayName: "Pedro" },
      }),
    );
  });
});
