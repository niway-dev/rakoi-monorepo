import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/hooks/use-viewport", () => {
  const state = { value: "mobile" as "mobile" | "desktop" | null };
  return {
    useViewport: () => state.value,
    VIEWPORTS: { mobile: 0, desktop: 768 },
    __setViewport: (v: "mobile" | "desktop" | null) => {
      state.value = v;
    },
  };
});

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...rest }: { children: React.ReactNode }) => (
    <a {...rest} href="#">
      {children}
    </a>
  ),
}));

import { ExpensesMatrix } from "../index";
import type { GroupMember } from "@rakoi/application/groups";
import type { ExpenseRow } from "@/server-functions/get-group-balances";

const members: GroupMember[] = [
  {
    id: "m1",
    userId: "u1",
    displayName: "Alice",
    email: null,
    role: "admin",
    isOffline: false,
    inviteToken: null,
    balance: 0,
  },
  {
    id: "m2",
    userId: "u2",
    displayName: "Bob",
    email: null,
    role: "member",
    isOffline: false,
    inviteToken: null,
    balance: 0,
  },
];

const expenses: ExpenseRow[] = [
  {
    id: "e1",
    description: "Cena",
    amount: 3000,
    splitType: "equal",
    createdAt: new Date("2026-04-01T12:00:00Z"),
    paidBy: [{ memberId: "m1", displayName: "Alice", amount: 3000 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 1500, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 1500, extraAmount: 0 },
    ],
  },
];

import * as ViewportModule from "@/hooks/use-viewport";

describe("<ExpensesMatrix /> — parent routing", () => {
  it("renders the mobile layout when useViewport returns 'mobile'", () => {
    (ViewportModule as unknown as { __setViewport: (v: "mobile") => void }).__setViewport("mobile");
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={members}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Mobile renders the view toggle with 'Per person'.
    expect(screen.getByRole("button", { name: /per person/i })).toBeInTheDocument();
  });

  it("renders the skeleton when useViewport returns null", () => {
    (ViewportModule as unknown as { __setViewport: (v: null) => void }).__setViewport(null);
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={members}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Skeleton renders placeholder divs, no matrix-specific text.
    expect(screen.queryByText(/per person/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Legend:/)).not.toBeInTheDocument();
  });
});
