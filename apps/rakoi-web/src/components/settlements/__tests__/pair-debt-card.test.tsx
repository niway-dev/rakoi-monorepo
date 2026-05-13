import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PairDebtCard } from "../pair-debt-card";
import { computePairDebts } from "@/lib/balances/per-pair-net";
import { buildPerPairMatrix } from "@/lib/balances/per-pair-matrix";
import { buildChain } from "@/lib/balances/chain-builder";
import { EXPENSES, MEMBER_BREAKDOWN, ANA, BETO } from "@/lib/balances/__tests__/fixtures";

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: {
      createSettlement: vi.fn(),
      createPayment: vi.fn(),
    },
  },
  createServerApi: () => ({
    groups: {
      createSettlement: vi.fn(),
      createPayment: vi.fn(),
    },
  }),
}));
vi.mock("@/server-functions/send-reminder", () => ({ sendReminder: vi.fn() }));
vi.mock("@/hooks/use-group-detail", () => ({
  groupDetailKeys: { all: ["group-detail"] },
}));
vi.mock("@/hooks/use-groups", () => ({
  groupKeys: { all: ["groups"] },
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

function renderWithClient(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

describe("PairDebtCard", () => {
  const matrix = buildPerPairMatrix(EXPENSES);
  const pair = computePairDebts(matrix, MEMBER_BREAKDOWN, undefined).find(
    (p) => p.debtorId === BETO && p.creditorId === ANA,
  )!;
  const rows = buildChain(pair, EXPENSES);

  it("renders the header collapsed and shows names + amount", () => {
    renderWithClient(
      <PairDebtCard
        pair={pair}
        rows={rows}
        payments={[]}
        currencyCode="PEN"
        groupId="g1"
        currentMemberId={undefined}
      />,
    );
    expect(screen.getByText(/Beto/)).toBeInTheDocument();
    expect(screen.getByText(/Ana/)).toBeInTheDocument();
    // CardHeader renders the amount twice (desktop + mobile responsive copies)
    expect(screen.getAllByText(/S\/21\.00/).length).toBeGreaterThan(0);
  });

  it("expands to show the chain rows on click", () => {
    renderWithClient(
      <PairDebtCard
        pair={pair}
        rows={rows}
        payments={[]}
        currencyCode="PEN"
        groupId="g1"
        currentMemberId={undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Beto/ }));
    expect(screen.getByText("Pizza")).toBeInTheDocument();
    expect(screen.getByText("Desayuno")).toBeInTheDocument();
    expect(screen.getByText("Taxi")).toBeInTheDocument();
  });
});
