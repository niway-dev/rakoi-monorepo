import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BalancesData } from "@rakoi/api-contract";

const state = vi.hoisted(() => ({ balances: undefined as unknown }));

vi.mock("@/lib/api-client", () => ({ api: {}, orpc: {} }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery: () => ({ data: { data: state.balances } }),
}));
vi.mock("@/hooks/use-group-detail", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-group-detail")>()),
  useGroupDetail: () => ({
    isPending: false,
    error: null,
    data: {
      data: {
        group: { id: "g-1", name: "Cusco", currencyCode: "PEN", memberCount: 3 },
        members: [{ id: "me", role: "admin" }],
        currentMemberId: "me",
      },
    },
  }),
}));
vi.mock("@/hooks/use-group-balances", () => ({ groupBalancesQueryOptions: () => ({}) }));
vi.mock("@/components/v2/group/group-screen", () => ({ GroupScreen: () => null }));
vi.mock("@/components/share-summary-modal", () => ({ ShareSummaryModal: () => null }));
vi.mock("@/components/groups/group-settings-drawer", () => ({ GroupSettingsDrawer: () => null }));
vi.mock("@/components/groups/group-delete-modal", () => ({
  GroupDeleteModal: ({ stats }: { stats: { pendingSettlementCount: number } }) => (
    <p>pending: {stats.pendingSettlementCount}</p>
  ),
}));

import { balances, debt, expense } from "@/components/v2/group/settle-up/__tests__/fixtures";
import { Route } from "../_authenticated/groups/$groupId/index";

const GroupDetailPage = Route.options.component!;

function renderWith(data: Partial<BalancesData>) {
  state.balances = balances(data);
  render(<GroupDetailPage />);
}

beforeEach(() => {
  vi.spyOn(Route, "useParams").mockReturnValue({ groupId: "g-1" } as never);
});

const legacy = [
  { ...debt("mateo", "me", 0), amount: 32300 },
  { ...debt("lucia", "me", 0), amount: 4200 },
];

describe("what the delete dialog warns about", () => {
  it("counts one pending settlement per debt and currency", () => {
    renderWith({
      simplifiedDebtsByCurrency: [debt("mateo", "me", 100), debt("mateo", "me", 100, "USD")],
    });

    expect(screen.getByText("pending: 2")).toBeInTheDocument();
  });

  // Without per-currency debts and with mixed currencies the figures cannot be
  // told apart, but there is still something pending.
  it("falls back to the legacy count when debts cannot be told apart", () => {
    renderWith({
      simplifiedDebtsByCurrency: undefined,
      simplifiedDebts: legacy,
      expenses: [expense({ currencyCode: "USD" })],
    });

    expect(screen.getByText("pending: 2")).toBeInTheDocument();
  });
});
