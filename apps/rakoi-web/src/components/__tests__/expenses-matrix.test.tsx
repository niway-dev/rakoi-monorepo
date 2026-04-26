import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

import { ExpensesMatrix } from "../expenses-matrix";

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

describe("<ExpensesMatrix /> — skeleton", () => {
  it("renders the section heading", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={[]}
        members={members}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByRole("heading", { name: /expenses/i })).toBeInTheDocument();
  });

  it("renders an empty-state card when there are no expenses", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={[]}
        members={members}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/no expenses yet/i)).toBeInTheDocument();
  });
});
