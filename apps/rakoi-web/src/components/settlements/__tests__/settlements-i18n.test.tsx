import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: {
      getBalances: vi.fn().mockResolvedValue({ data: null }),
    },
  },
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
vi.mock("@/hooks/use-group-detail", () => ({
  groupDetailKeys: { all: ["group-detail"] },
}));
vi.mock("@/hooks/use-groups", () => ({
  groupKeys: { all: ["groups"] },
}));
vi.mock("@/server-functions/send-reminder", () => ({ sendReminder: vi.fn() }));

import { SettlementsSection } from "../settlements-section";
import { CardHeader } from "../card-header";

function renderWithClient(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

describe("SettlementsSection — i18n", () => {
  it('renders "Who owes who?" heading via i18n', async () => {
    renderWithClient(
      <SettlementsSection groupId="g1" currentMemberId="m1" currencyCode="PEN" />,
    );
    // The i18n mock returns the key for unregistered keys, but "whoOwesWho" is registered in setup.ts
    // so it should render as "Who owes who?"
    expect(screen.getByRole("heading", { name: /who owes who/i })).toBeInTheDocument();
  });
});

describe("CardHeader — i18n", () => {
  it('renders "pays" text via i18n', () => {
    render(
      <CardHeader
        debtorId="m1"
        debtorName="Beto"
        creditorId="m2"
        creditorName="Ana"
        amount={5000}
        currencyCode="PEN"
        currentMemberId={undefined}
        isExpanded={false}
        onToggle={() => {}}
      />,
    );
    expect(screen.getByText(/pays/i)).toBeInTheDocument();
  });

  it('renders "You" for current user via tCommon("you")', () => {
    render(
      <CardHeader
        debtorId="m1"
        debtorName="Beto"
        creditorId="m2"
        creditorName="Ana"
        amount={5000}
        currencyCode="PEN"
        currentMemberId="m1"
        isExpanded={false}
        onToggle={() => {}}
      />,
    );
    expect(screen.getByText(/you/i)).toBeInTheDocument();
  });
});
