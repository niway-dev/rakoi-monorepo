import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GroupsPreviewHeader } from "../groups-preview-header";

vi.mock("@/server-functions/toggle-group-pin", () => ({
  toggleGroupPin: vi.fn().mockResolvedValue({ data: null, error: null }),
}));

const group = {
  id: "g1",
  name: "prueba 2",
  category: "other",
  memberCount: 3,
  expenseCount: 15,
  totalExpenses: 145000,
  currencyCode: "PEN",
  pinnedAt: null,
};

function withProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("GroupsPreviewHeader", () => {
  it("renders name + meta + open CTA", () => {
    render(withProviders(<GroupsPreviewHeader group={group} isAdmin={false} onOpen={() => {}} />));
    expect(screen.getByText("prueba 2")).toBeInTheDocument();
    expect(screen.getByText(/3 members/)).toBeInTheDocument();
    expect(screen.getByText(/15 expenses/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open group/i })).toBeInTheDocument();
  });

  it("clicking Open group fires onOpen with the group id", () => {
    const onOpen = vi.fn();
    render(withProviders(<GroupsPreviewHeader group={group} isAdmin={false} onOpen={onOpen} />));
    fireEvent.click(screen.getByRole("button", { name: /Open group/i }));
    expect(onOpen).toHaveBeenCalledWith("g1");
  });

  it("renders pin button", () => {
    render(withProviders(<GroupsPreviewHeader group={group} isAdmin={false} onOpen={() => {}} />));
    expect(screen.getByRole("button", { name: /Pin group/i })).toBeInTheDocument();
  });

  it("renders unpin button when group is pinned", () => {
    const pinnedGroup = { ...group, pinnedAt: new Date() };
    render(
      withProviders(<GroupsPreviewHeader group={pinnedGroup} isAdmin={false} onOpen={() => {}} />),
    );
    expect(screen.getByRole("button", { name: /Unpin group/i })).toBeInTheDocument();
  });

  it("does not render settings button for non-admin", () => {
    render(
      withProviders(
        <GroupsPreviewHeader
          group={group}
          isAdmin={false}
          onOpen={() => {}}
          onOpenSettings={() => {}}
        />,
      ),
    );
    expect(screen.queryByRole("button", { name: /Group settings/i })).not.toBeInTheDocument();
  });

  it("renders settings button for admin", () => {
    render(
      withProviders(
        <GroupsPreviewHeader
          group={group}
          isAdmin={true}
          onOpen={() => {}}
          onOpenSettings={() => {}}
        />,
      ),
    );
    expect(screen.getByRole("button", { name: /Group settings/i })).toBeInTheDocument();
  });
});
