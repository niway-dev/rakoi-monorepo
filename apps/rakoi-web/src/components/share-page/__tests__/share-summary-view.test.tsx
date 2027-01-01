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
    const { container } = renderView();
    expect(container.querySelector('[data-ui="v2"]')).not.toBeNull();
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
    const { container } = renderView(false, null);
    expect(screen.getByRole("heading", { name: "Summary not found" })).toBeInTheDocument();
    expect(
      screen.getByText("This share link may have expired or does not exist."),
    ).toBeInTheDocument();
    expect(container.querySelector('[data-ui="v2"]')).not.toBeNull();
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

  it("announces that it is loading", () => {
    const { container } = render(<ShareSummaryLoading />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    expect(container.querySelector('[data-ui="v2"]')).not.toBeNull();
  });
});
