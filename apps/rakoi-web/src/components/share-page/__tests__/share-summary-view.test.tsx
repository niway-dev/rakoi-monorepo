import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
    ...rest
  }: {
    children?: React.ReactNode;
    to?: string;
    search?: { redirect?: string };
  } & Record<string, unknown>) => (
    <a href={to} data-redirect={search?.redirect} {...(rest as Record<string, string>)}>
      {children}
    </a>
  ),
}));

import { ShareSummaryLoading, ShareSummaryView } from "../share-summary-view";
import type { ShareSummaryData } from "../share-summary-view";

const summary: ShareSummaryData = {
  group_name: "Viaje a Cusco",
  currency: "PEN",
  total_expenses: 184050,
  members: [
    {
      member_id: "m1",
      display_name: "Ana",
      is_offline: false,
      total_paid: 0,
      total_owed: 10,
      balance: -10,
    },
    {
      member_id: "m2",
      display_name: "Beto",
      is_offline: true,
      total_paid: 10,
      total_owed: 0,
      balance: 10,
    },
  ],
  settlements: [
    { from_member_id: "m1", from_name: "Ana", to_member_id: "m2", to_name: "Beto", amount: 6000 },
  ],
  generated_at: "2026-04-05T15:00:00.000Z",
  view_count: 12,
};

const renderView = (isAuthenticated = false, data: ShareSummaryData | null = summary) =>
  render(<ShareSummaryView data={data} isAuthenticated={isAuthenticated} redirectPath="/s/demo" />);

describe("<ShareSummaryView />", () => {
  it("shows the group, the total, the members and the views", () => {
    renderView();
    expect(screen.getByRole("heading", { level: 1, name: "Viaje a Cusco" })).toBeInTheDocument();
    expect(screen.getByText("Total Expenses").parentElement).toHaveTextContent("S/1,840.50");
    expect(screen.getByText("2 members")).toBeInTheDocument();
    expect(screen.getByText(/^Generated on April 5, 2026/)).toBeInTheDocument();
    expect(screen.getByText("12 views")).toBeInTheDocument();
  });

  it("uses the singular for one view", () => {
    renderView(false, { ...summary, view_count: 1 });
    expect(screen.getByText("1 view")).toBeInTheDocument();
  });

  it("explains a missing summary", () => {
    renderView(false, null);
    expect(screen.getByRole("heading", { name: "Summary not found" })).toBeInTheDocument();
    expect(
      screen.getByText("This share link may have expired or does not exist."),
    ).toBeInTheDocument();
  });

  it("tells a signed-out visitor what an account adds, and returns here afterwards", async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.getByRole("link", { name: "I have an account" })).toHaveAttribute(
      "data-redirect",
      "/s/demo",
    );

    for (const link of screen.getAllByRole("link", { name: "Sign up free" })) {
      expect(link).toHaveAttribute("data-redirect", "/s/demo");
    }

    await user.click(screen.getByRole("button", { name: "See details" }));
    const dialog = await screen.findByRole("dialog", { name: "Full details require an account" });
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);
    for (const [name, to] of [
      ["Create account", "/auth/signup"],
      ["Log in", "/auth/login"],
    ]) {
      const link = within(dialog).getByRole("link", { name });
      expect(link).toHaveAttribute("href", to);
      expect(link).toHaveAttribute("data-redirect", "/s/demo");
    }
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("does not ask a signed-in visitor to sign up in the summary", () => {
    renderView(true);
    expect(screen.queryByRole("button", { name: "See details" })).not.toBeInTheDocument();
    expect(screen.queryByText("Want the full picture?")).not.toBeInTheDocument();
  });

  it("shows totals, balances and debts in every currency apart", () => {
    renderView(false, {
      ...summary,
      total_expenses: 250000,
      total_expenses_by_currency: [
        { currency: "PEN", amountMinor: 100000 },
        { currency: "USD", amountMinor: 50000 },
        { currency: "JPY", amountMinor: 100000 },
      ],
      balances_by_currency: [
        { member_id: "m1", currency: "PEN", amountMinor: -5000 },
        { member_id: "m1", currency: "JPY", amountMinor: 5000 },
        { member_id: "m2", currency: "USD", amountMinor: 2500 },
      ],
      simplified_debts_by_currency: [
        {
          from_member_id: "m1",
          from_name: "Ana",
          to_member_id: "m2",
          to_name: "Beto",
          currency: "USD",
          amountMinor: 2500,
        },
      ],
    });

    const total = screen.getByText("Total Expenses").parentElement!;
    expect(total).toHaveTextContent("S/1,000.00");
    expect(total).toHaveTextContent("US$500.00");
    expect(total).toHaveTextContent("¥100,000");
    expect(total).not.toHaveTextContent("S/2,500.00");

    expect(screen.getByRole("heading", { name: "Balances" })).toBeInTheDocument();
    const balances = screen.getByTestId("share-balances");
    expect(balances).toHaveTextContent(/Ana.*−S\/50\.00.*\+¥5,000/);
    expect(balances).toHaveTextContent(/Beto.*\+US\$25\.00/);

    const debts = screen.getByTestId("share-settlements");
    expect(debts).toHaveTextContent(/US\$25\.00/);
    expect(debts).not.toHaveTextContent(/S\/25\.00/);
  });

  it("keeps rendering an old snapshot without the per-currency fields", () => {
    renderView();
    expect(screen.getByText("Total Expenses").parentElement).toHaveTextContent("S/1,840.50");
    expect(screen.getByTestId("share-balances")).toHaveTextContent(/Ana/);
    expect(screen.getByTestId("share-balances")).toHaveTextContent(/−S\/0\.10/);
    expect(screen.getByTestId("share-settlements")).toHaveTextContent(/S\/60\.00/);
  });

  it("announces that it is loading", () => {
    render(<ShareSummaryLoading />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });
});
