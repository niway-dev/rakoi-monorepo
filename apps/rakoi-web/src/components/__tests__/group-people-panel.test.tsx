import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { GroupMember } from "@rakoi/api-contract";

vi.mock("@/lib/api-client", () => ({ api: { groups: {} }, orpc: {} }));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), track: vi.fn() }));

import { GroupPeoplePanel, type GroupPeoplePanelProps } from "../group-people-panel";

const members: GroupMember[] = [
  {
    id: "m1",
    userId: "u1",
    displayName: "Andrea",
    email: null,
    role: "admin",
    isOffline: false,
    balance: 0,
  },
];

function renderPanel(overrides: Partial<GroupPeoplePanelProps> = {}) {
  const props: GroupPeoplePanelProps = {
    members,
    currencyCode: "PEN",
    currentMemberId: "m1",
    groupId: "g1",
    groupName: "Viaje a Cusco",
    inviteCode: "CUSCO123",
    isAdmin: true,
    onClose: vi.fn(),
    onShareSummary: vi.fn(),
    onSettings: vi.fn(),
    ...overrides,
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GroupPeoplePanel {...props} />
    </QueryClientProvider>,
  );
  return props;
}

// What the old group screen offered in tiles and cards of its own.
describe("GroupPeoplePanel", () => {
  it("keeps adding people and the invite link", () => {
    renderPanel();

    // The drawer has no dialog role, so the end-to-end specs find the panel by id.
    expect(screen.getByTestId("people-panel")).toContainElement(
      screen.getByTestId("add-member-name"),
    );
    expect(screen.getByText(/\/join\/CUSCO123/)).toBeInTheDocument();
  });

  it("opens the share summary", async () => {
    const props = renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "actionsTiles.shareSummary" }));

    expect(props.onShareSummary).toHaveBeenCalledOnce();
  });

  it("opens the group settings for admins only", async () => {
    const props = renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "settings" }));

    expect(props.onSettings).toHaveBeenCalledOnce();
  });

  it("hides the group settings from other members", () => {
    renderPanel({ isAdmin: false });

    expect(screen.queryByRole("button", { name: "settings" })).not.toBeInTheDocument();
  });
});
