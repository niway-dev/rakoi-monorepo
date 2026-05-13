import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GroupsShell } from "../groups-shell";
import { GroupsSidebar } from "../groups-sidebar";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/hooks/use-groups", () => ({
  useGroups: vi.fn(() => ({ data: null, isPending: false })),
  groupsQueryOptions: vi.fn(() => ({ queryKey: ["groups"], queryFn: vi.fn() })),
  useCreateGroup: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useJoinGroup: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}));
vi.mock("@/hooks/use-pin-group", () => ({
  usePinGroup: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}));
vi.mock("@/lib/analytics", () => ({
  captureException: vi.fn(),
  track: vi.fn(),
}));

const groups = [
  {
    id: "g1",
    name: "salida a playa",
    category: "beach",
    memberCount: 3,
    userBalance: 8220,
    currencyCode: "PEN",
    pinnedAt: null,
  },
  {
    id: "g2",
    name: "prueba 2",
    category: "other",
    memberCount: 3,
    userBalance: -33336,
    currencyCode: "PEN",
    pinnedAt: null,
  },
  {
    id: "g3",
    name: "depa miraflores",
    category: "home",
    memberCount: 3,
    userBalance: 0,
    currencyCode: "PEN",
    pinnedAt: null,
  },
];

function renderSidebar(props: Partial<React.ComponentProps<typeof GroupsSidebar>> = {}) {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <GroupsShell
        sidebar={
          <GroupsSidebar
            groups={groups}
            filter="all"
            onFilterChange={() => {}}
            search=""
            onSearchChange={() => {}}
            selectedId={null}
            onSelectGroup={() => {}}
            {...props}
          />
        }
        content={<div />}
      />
    </QueryClientProvider>,
  );
}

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

describe("GroupsSidebar", () => {
  it("renders all groups when filter is all", () => {
    renderSidebar();
    expect(screen.getByText("salida a playa")).toBeInTheDocument();
    expect(screen.getByText("prueba 2")).toBeInTheDocument();
    expect(screen.getByText("depa miraflores")).toBeInTheDocument();
  });

  it("renders badge filter buttons", () => {
    renderSidebar();
    expect(screen.getByRole("button", { name: "All" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "📌 Pinned" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "You Owe" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Owed to You" })).toBeInTheDocument();
  });

  it("shows only groups matching the owe filter", () => {
    renderSidebar({ filter: "owe" });
    expect(screen.getByText("prueba 2")).toBeInTheDocument();
    expect(screen.queryByText("salida a playa")).not.toBeInTheDocument();
    expect(screen.queryByText("depa miraflores")).not.toBeInTheDocument();
  });

  it("shows no-match message when search yields no results", () => {
    renderSidebar({ search: "zzznomatch" });
    expect(screen.getByText("No groups match your search.")).toBeInTheDocument();
  });
});
