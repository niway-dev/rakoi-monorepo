import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";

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

import { ExpensesMatrixDesktop as ExpensesMatrix } from "../desktop";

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

const expenses: ExpenseRow[] = [
  {
    id: "e1",
    description: "Cena",
    amount: 3000,
    splitType: "equal",
    createdAt: new Date("2026-04-01T12:00:00Z"),
    paidBy: [{ memberId: "m1", displayName: "Alice", amount: 3000 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 1000, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 1000, extraAmount: 0 },
      { memberId: "m3", displayName: "Carol", amount: 1000, extraAmount: 0 },
    ],
  },
  {
    id: "e2",
    description: "Taxi",
    amount: 1500,
    splitType: "shared",
    createdAt: new Date("2026-04-02T12:00:00Z"),
    paidBy: [{ memberId: "m2", displayName: "Bob", amount: 1500 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 750, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 750, extraAmount: 0 },
      // m3 not in expense — no split entry
    ],
  },
  {
    id: "e3",
    description: "Cafe",
    amount: 1000,
    splitType: "custom",
    createdAt: new Date("2026-04-03T12:00:00Z"),
    paidBy: [{ memberId: "m1", displayName: "Alice", amount: 1000 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 1000, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 0, extraAmount: 0 }, // explicitly skipped
      { memberId: "m3", displayName: "Carol", amount: 0, extraAmount: 0 }, // explicitly skipped
    ],
  },
];

const threeMembers: GroupMember[] = [
  ...members,
  {
    id: "m3",
    userId: null,
    displayName: "Carol",
    email: null,
    role: "member",
    isOffline: true,
    inviteToken: null,
    balance: 0,
  },
];

describe("<ExpensesMatrix /> — grid", () => {
  it("renders one row per expense with description and date · splitType", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText("Cena")).toBeInTheDocument();
    expect(screen.getByText("Taxi")).toBeInTheDocument();
    expect(screen.getByText("Cafe")).toBeInTheDocument();
    // Date · splitType caption present (es-PE short month + day)
    expect(screen.getByText(/abr.*equal/i)).toBeInTheDocument();
    expect(screen.getByText(/abr.*shared/i)).toBeInTheDocument();
    expect(screen.getByText(/abr.*custom/i)).toBeInTheDocument();
  });

  it("shows column headers for each member", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Current user shows as "You"
    expect(screen.getByRole("button", { name: /you/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /bob/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /carol/i })).toBeInTheDocument();
  });

  it("renders cell semantics: numeric value, em-dash for skipped, dot for not-in-expense", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );

    // e1 cells: all three members participate at 10.00
    const tens = screen.getAllByText("10.00");
    expect(tens.length).toBeGreaterThanOrEqual(3);

    // e3 cells: m2 and m3 are explicitly skipped → "—" appears in their cells
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(2);

    // e2 cells: m3 has no split entry → "·" appears for that cell
    const dots = screen.getAllByText("·");
    expect(dots.length).toBeGreaterThanOrEqual(1);
  });

  it("renders the TOTAL column with each expense amount and the grand total", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Per-row totals
    expect(screen.getByText("30.00")).toBeInTheDocument();
    expect(screen.getByText("15.00")).toBeInTheDocument();
    // 1000 cents = 10.00 — same string as cell value, so just assert "55.00" grand total
    expect(screen.getByText("55.00")).toBeInTheDocument();
  });

  it("renders the COLUMN SUM footer for each member", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/column sum/i)).toBeInTheDocument();
    // m1 sum: 10 + 7.50 + 10 = 27.50
    expect(screen.getByText("27.50")).toBeInTheDocument();
    // m2 sum: 10 + 7.50 + 0 = 17.50
    expect(screen.getByText("17.50")).toBeInTheDocument();
    // m3 sum: 10 + 0 (not in e2) + 0 (skipped in e3) = 10.00 → already asserted via "10.00"
  });
});

describe("<ExpensesMatrix /> — VIEWING panel", () => {
  it("starts focused on the current user with PAID, SHARE, NET stats", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/your breakdown/i)).toBeInTheDocument();
    expect(screen.getAllByText(/paid/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/share/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/net/i).length).toBeGreaterThanOrEqual(1);
    // m1 paid 30 + 10 = 40.00 → S/40.00
    expect(screen.getAllByText("S/40.00").length).toBeGreaterThanOrEqual(1);
    // m1 share 10 + 7.50 + 10 = 27.50 → S/27.50
    expect(screen.getAllByText("S/27.50").length).toBeGreaterThanOrEqual(1);
    // net = 40 - 27.50 = +12.50
    expect(screen.getAllByText("+S/12.50").length).toBeGreaterThanOrEqual(1);
  });

  it("switches to another member when their column header is clicked", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /bob/i }));
    expect(screen.getByText(/bob's breakdown/i)).toBeInTheDocument();
    // Bob paid 15.00, share = 7.50 + 7.50 + 0 = 17.50 → net = -2.50
    expect(screen.getAllByText("S/15.00").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("S/17.50").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("−S/2.50").length).toBeGreaterThanOrEqual(1);
  });
});

describe("<ExpensesMatrix /> — derivation panel", () => {
  it("renders the share = ... = total formula for the selected member", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Derivation kicker
    expect(screen.getByText(/your balance/i)).toBeInTheDocument();
    // Share chips for m1: 10.00 (Cena), 7.50 (Taxi), 10.00 (Cafe)
    // We can assert the sequence of values appears.
    expect(screen.getAllByText(/share =/i).length).toBeGreaterThanOrEqual(1);
    // Net line: paid - share = net
    expect(screen.getAllByText(/net =/i).length).toBeGreaterThanOrEqual(1);
  });

  it("renders the legend with all four cell semantics", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/legend/i)).toBeInTheDocument();
    expect(screen.getByText(/participated/i)).toBeInTheDocument();
    expect(screen.getByText(/explicitly skipped/i)).toBeInTheDocument();
    expect(screen.getByText(/not in this expense/i)).toBeInTheDocument();
    expect(screen.getByText(/paid the bill/i)).toBeInTheDocument();
  });
});

describe("<ExpensesMatrix /> — edit affordance", () => {
  it("renders an edit link per expense pointing to the expense edit page", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );

    const editCena = screen.getByRole("link", { name: /edit cena/i });
    expect(editCena).toHaveAttribute("data-to", "/groups/$groupId/expenses/$expenseId/edit");
    // The Link mock stores params in data-params; assert the expense ID is present.
    expect(editCena.getAttribute("data-params")).toContain("e1");

    const editTaxi = screen.getByRole("link", { name: /edit taxi/i });
    expect(editTaxi.getAttribute("data-params")).toContain("e2");
  });
});

describe("<ExpensesMatrix /> — payer indicator", () => {
  it("shows a payer marker in cells where the member is in paidBy", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Two payers in the fixture: m1 paid e1 and e3, m2 paid e2 → 3 payer markers.
    const markers = screen.getAllByLabelText(/paid s\//i);
    expect(markers.length).toBe(3);
  });

  it("encodes the per-cell paid amount in the marker's accessible label", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // m1 paid 30.00 on e1
    expect(screen.getByLabelText("Paid S/30.00")).toBeInTheDocument();
    // m2 paid 15.00 on e2
    expect(screen.getByLabelText("Paid S/15.00")).toBeInTheDocument();
    // m1 paid 10.00 on e3
    expect(screen.getByLabelText("Paid S/10.00")).toBeInTheDocument();
  });

  it("sums multiple paidBy entries for the same member into a single marker amount", () => {
    const multiPayer: ExpenseRow[] = [
      {
        id: "e-multi",
        description: "Split bill",
        amount: 5000,
        splitType: "shared",
        createdAt: new Date("2026-04-04T12:00:00Z"),
        paidBy: [
          { memberId: "m1", displayName: "Alice", amount: 2000 },
          { memberId: "m1", displayName: "Alice", amount: 1000 },
          { memberId: "m2", displayName: "Bob", amount: 2000 },
        ],
        splits: [
          { memberId: "m1", displayName: "Alice", amount: 2500, extraAmount: 0 },
          { memberId: "m2", displayName: "Bob", amount: 2500, extraAmount: 0 },
        ],
      },
    ];

    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={multiPayer}
        members={members}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // m1's two paidBy rows summed: 2000 + 1000 = 30.00
    expect(screen.getByLabelText("Paid S/30.00")).toBeInTheDocument();
    // m2 alone: 20.00
    expect(screen.getByLabelText("Paid S/20.00")).toBeInTheDocument();
  });
});
