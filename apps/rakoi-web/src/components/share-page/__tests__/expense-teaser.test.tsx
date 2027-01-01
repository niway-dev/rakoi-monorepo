import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
    ...rest
  }: { children: React.ReactNode; to?: string; search?: { redirect?: string } } & Record<
    string,
    unknown
  >) => (
    <a href={to} data-redirect={search?.redirect} {...(rest as Record<string, string>)}>
      {children}
    </a>
  ),
}));

import { ExpenseBreakdownTeaser } from "../expense-teaser";

const members = [
  { member_id: "m1", display_name: "Angelo" },
  { member_id: "m2", display_name: "Fabrizio" },
  { member_id: "m3", display_name: "Newton" },
];

describe("<ExpenseBreakdownTeaser />", () => {
  it("renders a column header initial for each member", () => {
    render(<ExpenseBreakdownTeaser members={members} currency="PEN" redirectPath="/s/test" />);
    expect(screen.getAllByText("A").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("F").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("N").length).toBeGreaterThanOrEqual(1);
  });

  it("renders the section heading", () => {
    render(<ExpenseBreakdownTeaser members={members} currency="PEN" redirectPath="/s/test" />);
    expect(screen.getByRole("heading", { name: /expense breakdown/i })).toBeInTheDocument();
  });

  it("renders a Sign up free link pointing to /auth/signup", () => {
    render(<ExpenseBreakdownTeaser members={members} currency="PEN" redirectPath="/s/test" />);
    const link = screen.getByRole("link", { name: /sign up free/i });
    expect(link).toHaveAttribute("href", "/auth/signup");
    expect(link).toHaveAttribute("data-redirect", "/s/test");
  });

  it("renders a Log in link pointing to /auth/login", () => {
    render(<ExpenseBreakdownTeaser members={members} currency="PEN" redirectPath="/s/test" />);
    const link = screen.getByRole("link", { name: /log in/i });
    expect(link).toHaveAttribute("href", "/auth/login");
    expect(link).toHaveAttribute("data-redirect", "/s/test");
  });

  it("renders 5 fake expense rows", () => {
    render(<ExpenseBreakdownTeaser members={members} currency="PEN" redirectPath="/s/test" />);
    // Each row has a data-testid="fake-expense-row"
    expect(screen.getAllByTestId("fake-expense-row")).toHaveLength(5);
  });
});
