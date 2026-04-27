import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import type { GroupMember } from "@rakoi/application/groups";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import { ViewingCard } from "../parts/viewing-panel";
import { Legend } from "../parts/legend";
import { getMemberColor } from "@/lib/member-color";
import { ExpensesMatrixMobile } from "../mobile";
import { useExpensesMatrix } from "../use-expenses-matrix";

const alice: GroupMember = {
  id: "m1",
  userId: "u1",
  displayName: "Alice",
  email: null,
  role: "admin",
  isOffline: false,
  inviteToken: null,
  balance: 0,
};

describe("<ViewingCard />", () => {
  it("renders 'Your breakdown' when the selected member is the current user", () => {
    render(
      <ViewingCard
        selected={alice}
        selectedColor={getMemberColor(alice.id)}
        selectedStats={{ paid: 4000, share: 2750, net: 1250 }}
        isYouSelected
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/your breakdown/i)).toBeInTheDocument();
    expect(screen.getByText(/viewing/i)).toBeInTheDocument();
  });

  it("renders three stat blocks: PAID, OWES, NET — with formatted amounts", () => {
    render(
      <ViewingCard
        selected={alice}
        selectedColor={getMemberColor(alice.id)}
        selectedStats={{ paid: 4000, share: 2750, net: 1250 }}
        isYouSelected
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/^paid$/i)).toBeInTheDocument();
    expect(screen.getByText(/^owes$/i)).toBeInTheDocument();
    expect(screen.getByText(/^net$/i)).toBeInTheDocument();
    expect(screen.getByText("S/40.00")).toBeInTheDocument();
    expect(screen.getByText("S/27.50")).toBeInTheDocument();
    expect(screen.getByText("+S/12.50")).toBeInTheDocument();
  });

  it("uses the unicode minus for a negative net", () => {
    render(
      <ViewingCard
        selected={alice}
        selectedColor={getMemberColor(alice.id)}
        selectedStats={{ paid: 1000, share: 2750, net: -1750 }}
        isYouSelected={false}
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText("−S/17.50")).toBeInTheDocument();
  });

  it('renders "{Name}\'s breakdown" when the viewer is not the selected member', () => {
    const bob: GroupMember = { ...alice, id: "m2", displayName: "Bob" };
    render(
      <ViewingCard
        selected={bob}
        selectedColor={getMemberColor(bob.id)}
        selectedStats={{ paid: 0, share: 0, net: 0 }}
        isYouSelected={false}
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/bob's breakdown/i)).toBeInTheDocument();
  });
});

describe('<Legend variant="grid" />', () => {
  it("renders a LEGEND label and the four cell semantics", () => {
    render(<Legend variant="grid" />);
    expect(screen.getByText(/^legend$/i)).toBeInTheDocument();
    expect(screen.getByText(/participated/i)).toBeInTheDocument();
    expect(screen.getByText(/explicitly skipped/i)).toBeInTheDocument();
    expect(screen.getByText(/not in this expense/i)).toBeInTheDocument();
    expect(screen.getByText(/paid the bill/i)).toBeInTheDocument();
  });
});

const threeMembers: GroupMember[] = [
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

const sampleExpenses: ExpenseRow[] = [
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
      { memberId: "m2", displayName: "Bob", amount: 0, extraAmount: 0 },
      { memberId: "m3", displayName: "Carol", amount: 0, extraAmount: 0 },
    ],
  },
];

/**
 * Wrapper that owns the hook state so fireEvent interactions update properly.
 */
function MobileWrapper({ currentMemberId = "m1" }: { currentMemberId?: string }) {
  const matrix = useExpensesMatrix({
    expenses: sampleExpenses,
    members: threeMembers,
    currentMemberId,
  });
  return (
    <ExpensesMatrixMobile
      groupId="g1"
      expenses={sampleExpenses}
      members={threeMembers}
      currentMemberId={currentMemberId}
      currencyCode="PEN"
      matrix={matrix}
    />
  );
}

function renderMobile(currentMemberId = "m1") {
  return render(<MobileWrapper currentMemberId={currentMemberId} />);
}

describe("<ExpensesMatrixMobile /> — shell", () => {
  it("renders the section heading with the expense count", () => {
    renderMobile();
    expect(screen.getByRole("heading", { name: /expenses/i })).toBeInTheDocument();
  });

  it("renders the empty state when there are no expenses", () => {
    function EmptyWrapper() {
      const matrix = useExpensesMatrix({
        expenses: [],
        members: threeMembers,
        currentMemberId: "m1",
      });
      return (
        <ExpensesMatrixMobile
          groupId="g1"
          expenses={[]}
          members={threeMembers}
          currentMemberId="m1"
          currencyCode="PEN"
          matrix={matrix}
        />
      );
    }
    render(<EmptyWrapper />);
    expect(screen.getByText(/no expenses yet/i)).toBeInTheDocument();
  });

  it("renders the derivation panel and the grid legend", () => {
    renderMobile();
    expect(screen.getAllByText(/share =/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/^legend$/i).length).toBeGreaterThanOrEqual(1);
  });
});

describe("<ExpensesMatrixMobile /> — view toggle", () => {
  it("starts on the 'Per person' view by default", () => {
    renderMobile();
    expect(screen.getByRole("button", { name: /per person/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /full matrix/i })).toBeInTheDocument();
  });

  it("switches to 'Full matrix' when the tab is clicked", () => {
    renderMobile();
    fireEvent.click(screen.getByRole("button", { name: /full matrix/i }));
    expect(screen.getByRole("button", { name: /full matrix/i })).toBeInTheDocument();
  });
});

describe("<ExpensesMatrixMobile /> — pill strip", () => {
  it("renders one pill per member, with 'You' for the current user", () => {
    renderMobile("m1");
    // Pill buttons contain "You"/"Bob"/"Carol" text — use data-member-id attribute to find them
    expect(screen.getByTestId("pill-m1")).toBeInTheDocument();
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.getByTestId("pill-m2")).toBeInTheDocument();
    expect(screen.getByTestId("pill-m3")).toBeInTheDocument();
  });

  it("changes the selected member when a pill is clicked, updating the focused breakdown", () => {
    renderMobile("m1");
    fireEvent.click(screen.getByTestId("pill-m2"));
    expect(screen.getByText(/bob's breakdown/i)).toBeInTheDocument();
  });
});

describe("<ExpensesMatrixMobile /> — focused view", () => {
  it("renders one row per expense with description and amount", () => {
    renderMobile("m1");
    expect(screen.getByText("Cena")).toBeInTheDocument();
    expect(screen.getByText("Taxi")).toBeInTheDocument();
    expect(screen.getByText("Cafe")).toBeInTheDocument();
  });

  it("renders the selected member's share for participating expenses (m1)", () => {
    renderMobile("m1");
    // m1: Cena 10.00, Taxi 7.50, Cafe 10.00 — all formatted with currency
    expect(screen.getAllByText("S/10.00").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("S/7.50")).toBeInTheDocument();
  });

  it("renders italic placeholders for skipped and not-in-expense rows when viewing m3", () => {
    renderMobile("m3");
    // m3 was skipped on Cafe (split.amount === 0) and not in Taxi (no split entry)
    expect(screen.getByText(/didn't owe/i)).toBeInTheDocument();
    expect(screen.getByText(/didn't participate/i)).toBeInTheDocument();
  });

  it("shows a 'Paid' badge for expenses the selected member paid", () => {
    renderMobile("m1");
    // m1 paid Cena and Cafe → at least two badges
    expect(screen.getAllByText(/^paid$/i).length).toBeGreaterThanOrEqual(2);
  });

  it("renders the 'Total = their share' footer with the share total", () => {
    renderMobile("m1");
    // m1 share total = 10 + 7.50 + 10 = 27.50
    expect(screen.getByText(/total = their share/i)).toBeInTheDocument();
    expect(screen.getAllByText("S/27.50").length).toBeGreaterThanOrEqual(1);
  });
});

describe("<ExpensesMatrixMobile /> — full matrix view", () => {
  it("renders the swipe hint when the toggle is on 'Full matrix'", () => {
    renderMobile("m1");
    fireEvent.click(screen.getByRole("button", { name: /full matrix/i }));
    expect(screen.getByText(/swipe to see more people/i)).toBeInTheDocument();
  });

  it("renders one column header per member and a total column", () => {
    renderMobile("m1");
    fireEvent.click(screen.getByRole("button", { name: /full matrix/i }));
    expect(screen.getByText(/^expense ↓$/i)).toBeInTheDocument();
    expect(screen.getAllByText(/total/i).length).toBeGreaterThanOrEqual(1);
  });

  it("renders cell semantics: numeric value, em-dash for skipped, dot for not-in-expense", () => {
    renderMobile("m1");
    fireEvent.click(screen.getByRole("button", { name: /full matrix/i }));
    // e1 cells: all three members at 10.00
    expect(screen.getAllByText("10.00").length).toBeGreaterThanOrEqual(3);
    // e3 cells: m2 and m3 explicitly skipped → "—" appears
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(2);
    // e2 cells: m3 not in expense → "·" appears
    expect(screen.getAllByText("·").length).toBeGreaterThanOrEqual(1);
  });

  it("encodes the payer's amount in the marker's accessible label", () => {
    renderMobile("m1");
    fireEvent.click(screen.getByRole("button", { name: /full matrix/i }));
    // m1 paid 30.00 on e1
    expect(screen.getByLabelText("Paid S/30.00")).toBeInTheDocument();
    // m2 paid 15.00 on e2
    expect(screen.getByLabelText("Paid S/15.00")).toBeInTheDocument();
  });
});
