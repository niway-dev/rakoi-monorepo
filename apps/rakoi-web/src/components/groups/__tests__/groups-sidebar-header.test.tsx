import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GroupsSidebarHeader } from "../groups-sidebar-header";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/hooks/use-groups", () => ({
  useCreateGroup: () => ({ mutate: vi.fn(), isPending: false }),
  useJoinGroup: () => ({ mutate: vi.fn(), isPending: false }),
  groupKeys: { all: ["groups"] },
  groupsQueryOptions: () => ({ queryKey: ["groups"], queryFn: vi.fn() }),
}));

vi.mock("@/lib/analytics", () => ({
  track: vi.fn(),
  captureException: vi.fn(),
}));

describe("GroupsSidebarHeader", () => {
  it("renders title and active group count", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <GroupsSidebarHeader totalGroups={8} />
      </QueryClientProvider>,
    );
    expect(screen.getByText("My groups")).toBeInTheDocument();
    expect(screen.getByText("8 active")).toBeInTheDocument();
    expect(screen.getByText("Start a new group")).toBeInTheDocument();
    expect(screen.getByText("Join")).toBeInTheDocument();
  });
});
