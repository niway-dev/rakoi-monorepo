import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GroupsShell } from "../groups-shell";
import { GroupsPreviewPane } from "../groups-preview-pane";

vi.mock("@/server-functions/get-group-balances", () => ({
  getGroupBalances: vi.fn().mockResolvedValue({ data: null, error: null }),
}));

vi.mock("@/server-functions/toggle-group-pin", () => ({
  toggleGroupPin: vi.fn().mockResolvedValue({ data: null, error: null }),
}));

const group = {
  id: "g1",
  name: "salida a playa",
  category: "beach",
  memberCount: 3,
  expenseCount: 8,
  totalExpenses: 48200,
  currencyCode: "PEN",
  userBalance: 8220,
  pinnedAt: null,
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: false,
    media: q,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
});

function withProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <GroupsShell sidebar={<div />} content={ui} />
    </QueryClientProvider>
  );
}

describe("GroupsPreviewPane", () => {
  it("renders empty state when no group is selected", () => {
    render(
      withProviders(<GroupsPreviewPane group={null} isAdmin={false} onOpenGroup={() => {}} />),
    );
    expect(screen.getByText(/Select a group/i)).toBeInTheDocument();
  });

  it("renders preview content when a group is selected", () => {
    render(
      withProviders(<GroupsPreviewPane group={group} isAdmin={false} onOpenGroup={() => {}} />),
    );
    expect(screen.getByText("salida a playa")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open group/i })).toBeInTheDocument();
  });

  it("clicking Open group fires onOpenGroup with the group id", () => {
    const onOpenGroup = vi.fn();
    render(
      withProviders(<GroupsPreviewPane group={group} isAdmin={false} onOpenGroup={onOpenGroup} />),
    );
    fireEvent.click(screen.getByRole("button", { name: /Open group/i }));
    expect(onOpenGroup).toHaveBeenCalledWith("g1");
  });
});
