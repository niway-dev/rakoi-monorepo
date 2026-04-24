import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

import { DetailsDrawer } from "../details-drawer";

import type { ExpenseRow, MemberBreakdown } from "@/server-functions/get-group-balances";

const expenses: ExpenseRow[] = [
  {
    id: "e1",
    description: "Cena",
    amount: 2000,
    splitType: "equal",
    createdAt: new Date("2026-04-01T12:00:00Z"),
    paidBy: [{ memberId: "m1", displayName: "Alice", amount: 2000 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 1000, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 1000, extraAmount: 0 },
    ],
  },
];

const memberBreakdown: MemberBreakdown[] = [
  {
    memberId: "m1",
    displayName: "Alice",
    isOffline: false,
    totalPaid: 2000,
    totalOwed: 1000,
    totalSent: 0,
    totalReceived: 0,
    balance: 1000,
  },
  {
    memberId: "m2",
    displayName: "Bob",
    isOffline: false,
    totalPaid: 0,
    totalOwed: 1000,
    totalSent: 0,
    totalReceived: 0,
    balance: -1000,
  },
];

describe("<DetailsDrawer />", () => {
  it("renders expenses and the member breakdown with status", () => {
    render(
      <DetailsDrawer
        expenses={expenses}
        memberBreakdown={memberBreakdown}
        totalExpenses={2000}
        currencyCode="PEN"
        currentMemberId="m1"
        groupId="g1"
        onClose={() => {}}
      />,
    );

    // Expense row renders the description.
    expect(screen.getByText("Cena")).toBeInTheDocument();

    // Member breakdown section is present.
    expect(screen.getByRole("heading", { name: /member breakdown/i })).toBeInTheDocument();

    // Debtor shows "Owes", creditor shows "Owed".
    expect(screen.getByText(/owes/i)).toBeInTheDocument();
    expect(screen.getByText(/^owed/i)).toBeInTheDocument();
  });

  it("renders an empty state when there are no expenses", () => {
    render(
      <DetailsDrawer
        expenses={[]}
        memberBreakdown={memberBreakdown}
        totalExpenses={0}
        currencyCode="PEN"
        currentMemberId="m1"
        groupId="g1"
        onClose={() => {}}
      />,
    );

    expect(screen.getByText(/no expenses yet/i)).toBeInTheDocument();
  });
});
