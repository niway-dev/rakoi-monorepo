import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GroupsShell } from "../groups-shell";
import { GroupsSidebar } from "../groups-sidebar";

vi.mock("@/hooks/use-groups", () => ({
  useGroups: vi.fn(() => ({ data: null, isPending: false })),
  groupsQueryOptions: vi.fn(() => ({ queryKey: ["groups"], queryFn: vi.fn() })),
  useCreateGroup: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useJoinGroup: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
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
  },
  {
    id: "g2",
    name: "prueba 2",
    category: "other",
    memberCount: 3,
    userBalance: -33336,
    currencyCode: "PEN",
  },
  {
    id: "g3",
    name: "depa miraflores",
    category: "home",
    memberCount: 3,
    userBalance: 0,
    currencyCode: "PEN",
  },
];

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
  it("renders all three segments with the right counts", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <GroupsShell
          sidebar={
            <GroupsSidebar
              groups={groups}
              currencyCode="PEN"
              filter="all"
              onFilterChange={() => {}}
              search=""
              onSearchChange={() => {}}
              selectedId={null}
              onSelectGroup={() => {}}
            />
          }
          content={<div />}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Action needed")).toBeInTheDocument();
    expect(screen.getByText("They owe you")).toBeInTheDocument();
    expect(screen.getByText("Settled up")).toBeInTheDocument();
    expect(screen.getByText("salida a playa")).toBeInTheDocument();
    expect(screen.getByText("depa miraflores")).toBeInTheDocument();
  });

  it("hides the settled segment when a non-all filter is active", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <GroupsShell
          sidebar={
            <GroupsSidebar
              groups={groups}
              currencyCode="PEN"
              filter="owe"
              onFilterChange={() => {}}
              search=""
              onSearchChange={() => {}}
              selectedId={null}
              onSelectGroup={() => {}}
            />
          }
          content={<div />}
        />
      </QueryClientProvider>,
    );
    expect(screen.queryByText("Settled up")).not.toBeInTheDocument();
    expect(screen.queryByText("They owe you")).not.toBeInTheDocument();
    expect(screen.getByText("Action needed")).toBeInTheDocument();
  });
});
