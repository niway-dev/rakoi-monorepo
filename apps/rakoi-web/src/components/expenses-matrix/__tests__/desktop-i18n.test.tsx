import { describe, it, expect, vi } from "vitest";
import { render, screen, renderHook } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { ExpenseRow } from "@rakoi/api-contract";
import type { GroupMember } from "@rakoi/api-contract";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    params,
    to,
    ...props
  }: ComponentProps<"a"> & { params?: Record<string, string>; to?: string }) => (
    <a {...props} href="#" data-to={to} data-params={params ? JSON.stringify(params) : undefined}>
      {children}
    </a>
  ),
}));

import { ExpensesMatrixDesktop } from "../desktop";
import { useExpensesMatrix } from "../use-expenses-matrix";

const members: GroupMember[] = [
  {
    id: "m1",
    userId: "u1",
    displayName: "Alice",
    email: null,
    role: "admin",
    isOffline: false,
    balance: 0,
  },
  {
    id: "m2",
    userId: "u2",
    displayName: "Bob",
    email: null,
    role: "member",
    isOffline: false,
    balance: 0,
  },
];

const expenses: ExpenseRow[] = [
  {
    id: "e1",
    description: "Cena",
    amount: 3000,
    splitType: "even",
    createdAt: "2026-04-01T12:00:00Z",
    paidBy: [{ memberId: "m1", displayName: "Alice", amount: 3000 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 1500, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 1500, extraAmount: 0 },
    ],
  },
];

function renderDesktop(currentMemberId = "m1", expensesArg = expenses, membersArg = members) {
  const { result } = renderHook(() =>
    useExpensesMatrix({ expenses: expensesArg, members: membersArg, currentMemberId }),
  );
  return render(
    <ExpensesMatrixDesktop
      groupId="g1"
      expenses={expensesArg}
      members={membersArg}
      currentMemberId={currentMemberId}
      currencyCode="PEN"
      matrix={result.current}
    />,
  );
}

describe("<ExpensesMatrixDesktop /> — i18n", () => {
  it('renders "Expenses" heading via i18n (matrix.title)', () => {
    renderDesktop("m1", [], members);
    expect(screen.getByRole("heading", { name: /expenses/i })).toBeInTheDocument();
  });

  it('renders "No expenses yet" via i18n (matrix.noExpenses)', () => {
    renderDesktop("m1", [], members);
    expect(screen.getByText(/no expenses yet/i)).toBeInTheDocument();
  });

  it("renders the split type label via i18n (matrix.splitEven)", () => {
    renderDesktop();
    // "even" split type should render as translated label
    expect(screen.getByText(/even/i)).toBeInTheDocument();
  });
});
