import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PayActions } from "../pay-actions";

vi.mock("@/lib/api-client", () => ({
  api: {
    payments: { sendReminder: vi.fn() },
    groups: {
      createSettlement: vi.fn(),
      createPayment: vi.fn(),
    },
  },
}));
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

const baseProps = {
  groupId: "g1",
  debtorId: "m-debtor",
  debtorName: "Beto",
  creditorId: "m-creditor",
  creditorName: "Ana",
  amount: 5000,
  currencyCode: "PEN",
  isSettled: false,
};

describe("PayActions", () => {
  it("renders the 'Pay' button when current user is the debtor", () => {
    renderWithClient(<PayActions {...baseProps} currentMemberId="m-debtor" />);
    // The i18n mock returns the key string for t("payActions.pay")
    expect(screen.getByRole("button", { name: /payActions\.pay/i })).toBeInTheDocument();
  });

  it("renders the 'Mark Paid' button when current user is the creditor", () => {
    renderWithClient(<PayActions {...baseProps} currentMemberId="m-creditor" />);
    // The i18n mock returns the key string for t("payActions.markPaid")
    expect(screen.getByRole("button", { name: /payActions\.markPaid/i })).toBeInTheDocument();
  });

  it("renders reminder buttons when current user is the creditor", () => {
    renderWithClient(<PayActions {...baseProps} currentMemberId="m-creditor" />);
    expect(screen.getByTitle("payActions.sendReminder")).toBeInTheDocument();
    expect(screen.getByTitle("payActions.sendWhatsapp")).toBeInTheDocument();
  });

  it("renders nothing when the debt is settled", () => {
    const { container } = renderWithClient(
      <PayActions {...baseProps} currentMemberId="m-debtor" isSettled={true} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing for a non-participant", () => {
    const { container } = renderWithClient(<PayActions {...baseProps} currentMemberId="m-other" />);
    expect(container.firstChild).toBeNull();
  });
});
