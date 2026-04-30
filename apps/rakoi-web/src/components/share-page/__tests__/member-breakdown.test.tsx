import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { MemberBreakdown } from "../member-breakdown";

const members = [
  {
    member_id: "m1",
    display_name: "Angelo",
    total_paid: 0,
    total_owed: 9406,
    balance: -9406,
    is_offline: false,
  },
  {
    member_id: "m2",
    display_name: "Newton",
    total_paid: 10240,
    total_owed: 9406,
    balance: 834,
    is_offline: false,
  },
  {
    member_id: "m3",
    display_name: "jp",
    total_paid: 30800,
    total_owed: 6846,
    balance: 23954,
    is_offline: false,
  },
];

describe("<MemberBreakdown />", () => {
  it("renders each member's display name", () => {
    render(<MemberBreakdown members={members} currency="PEN" />);
    expect(screen.getByText("Angelo")).toBeInTheDocument();
    expect(screen.getByText("Newton")).toBeInTheDocument();
    expect(screen.getByText("jp")).toBeInTheDocument();
  });

  it("renders the avatar initial for each member", () => {
    render(<MemberBreakdown members={members} currency="PEN" />);
    expect(screen.getAllByText("A").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("N").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("J").length).toBeGreaterThanOrEqual(1);
  });

  it("shows positive balance in green for creditors", () => {
    render(<MemberBreakdown members={members} currency="PEN" />);
    // Newton has +S/8.34 — rendered as positive
    const positiveEl = screen.getByTestId("balance-m2");
    expect(positiveEl).toHaveClass("text-positive");
  });

  it("shows negative balance in red for debtors", () => {
    render(<MemberBreakdown members={members} currency="PEN" />);
    const negativeEl = screen.getByTestId("balance-m1");
    expect(negativeEl).toHaveClass("text-negative");
  });

  it("shows Settled for zero balance", () => {
    const settled = [
      {
        member_id: "m4",
        display_name: "Laura",
        total_paid: 5000,
        total_owed: 5000,
        balance: 0,
        is_offline: false,
      },
    ];
    render(<MemberBreakdown members={settled} currency="PEN" />);
    expect(screen.getByText("Settled")).toBeInTheDocument();
  });

  it("does not render a table element", () => {
    const { container } = render(<MemberBreakdown members={members} currency="PEN" />);
    expect(container.querySelector("table")).toBeNull();
  });
});
