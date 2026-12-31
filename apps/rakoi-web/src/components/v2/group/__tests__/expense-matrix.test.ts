import { describe, expect, it } from "vitest";
import type { ExpenseRow, GroupMember } from "@rakoi/api-contract";
import { buildExpenseMatrix, explainBalance, groupCurrencies } from "../expense-matrix";

const member = (
  id: string,
  displayName: string,
  userId: string | null = `u-${id}`,
): GroupMember => ({
  id,
  userId,
  displayName,
  email: null,
  role: "member",
  isOffline: userId === null,
  balance: 0,
});

const members = [
  member("diego", "Diego"),
  member("me", "Andrea"),
  member("lucia", "Lucía"),
  member("mateo", "Mateo", null), // no account
];

const part = (memberId: string, amount: number) => ({ memberId, displayName: memberId, amount });

function expense(
  id: string,
  payers: Array<[string, number]>,
  shares: Array<[string, number]>,
  extra: Partial<ExpenseRow> = {},
): ExpenseRow {
  return {
    id,
    description: id,
    amount: payers.reduce((sum, [, amount]) => sum + amount, 0),
    splitType: "even",
    currencyCode: "PEN",
    createdAt: "2026-12-30T12:00:00.000Z",
    paidBy: payers.map(([memberId, amount]) => part(memberId, amount)),
    splits: shares.map(([memberId, amount]) => ({ ...part(memberId, amount), extraAmount: 0 })),
    ...extra,
  };
}

// The board's "Viaje a Cusco"; dinner is the unequal split (Diego had extras).
const cusco = [
  expense(
    "dinner",
    [["lucia", 21800]],
    [
      ["me", 4500],
      ["diego", 8300],
      ["lucia", 4500],
      ["mateo", 4500],
    ],
    { splitType: "extras" },
  ),
  expense(
    "train",
    [["diego", 52000]],
    [
      ["me", 13000],
      ["diego", 13000],
      ["lucia", 13000],
      ["mateo", 13000],
    ],
  ),
  expense(
    "shopping",
    [["me", 9600]],
    [
      ["me", 2400],
      ["diego", 2400],
      ["lucia", 2400],
      ["mateo", 2400],
    ],
  ),
  expense(
    "taxi",
    [["mateo", 4800]],
    [
      ["me", 1200],
      ["diego", 1200],
      ["lucia", 1200],
      ["mateo", 1200],
    ],
  ),
  expense(
    "airbnb",
    [["me", 64000]],
    [
      ["me", 16000],
      ["diego", 16000],
      ["lucia", 16000],
      ["mateo", 16000],
    ],
  ),
];

const build = (expenses: ExpenseRow[]) =>
  buildExpenseMatrix({ expenses, members, currentMemberId: "me", groupCurrency: "PEN" });

describe("buildExpenseMatrix", () => {
  it("puts the current user first and keeps members without an account", () => {
    const { columns } = build(cusco);

    expect(columns.map((c) => [c.memberId, c.isCurrentUser])).toEqual([
      ["me", true],
      ["diego", false],
      ["lucia", false],
      ["mateo", false],
    ]);
  });

  it("gives each row the members' shares and marks who paid", () => {
    const [dinner, , , taxi] = build(cusco).rows;

    expect(dinner!.cells).toEqual([
      { share: 4500, paid: false },
      { share: 8300, paid: false },
      { share: 4500, paid: true },
      { share: 4500, paid: false },
    ]);
    expect(taxi!.cells[3]).toEqual({ share: 1200, paid: true });
  });

  it("totals each column and the whole group", () => {
    expect(build(cusco).totals).toEqual([
      {
        currency: "PEN",
        shares: [37100, 40900, 37100, 37100],
        paid: [73600, 52000, 21800, 4800],
        total: 152200,
      },
    ]);
  });

  it("leaves a member who is not in the split without a share, but shows that they paid", () => {
    const [gift] = build([expense("gift", [["me", 3000]], [["diego", 3000]])]).rows;

    expect(gift!.cells[0]).toEqual({ share: null, paid: true });
    expect(gift!.cells[1]).toEqual({ share: 3000, paid: false });
  });

  it("marks every payer of an expense several people paid", () => {
    const [row] = build([
      expense(
        "hotel",
        [
          ["me", 600],
          ["diego", 400],
        ],
        [
          ["me", 500],
          ["diego", 500],
        ],
      ),
    ]).rows;

    expect(row!.cells.map((c) => c.paid)).toEqual([true, true, false, false]);
  });

  it("adds a column for someone who left the group, so the columns still add up", () => {
    const { columns, totals } = build([
      expense(
        "old",
        [["gone", 1000]],
        [
          ["me", 500],
          ["gone", 500],
        ],
      ),
    ]);

    expect(columns.at(-1)).toEqual({ memberId: "gone", name: "gone", isCurrentUser: false });
    expect(totals[0]!.shares.reduce((a, b) => a + b, 0)).toBe(totals[0]!.total);
  });

  it("totals each currency apart", () => {
    const { rows, totals } = build([
      expense("pesos", [["me", 2000]], [["diego", 2000]]),
      expense("dollars", [["diego", 500]], [["me", 500]], { currencyCode: "USD" }),
    ]);

    expect(rows.map((r) => r.currency)).toEqual(["PEN", "USD"]);
    expect(totals.map((t) => [t.currency, t.total, t.shares[0]])).toEqual([
      ["PEN", 2000, 0],
      ["USD", 500, 500],
    ]);
  });
});

describe("explainBalance", () => {
  it("is what you paid minus your share when nobody has paid back yet", () => {
    expect(explainBalance({ paid: 73600, share: 37100, balance: 36500 })).toEqual({
      paid: 73600,
      share: 37100,
      balance: 36500,
      payments: 0,
    });
  });

  it("reports money already paid back to others as positive", () => {
    expect(explainBalance({ paid: 0, share: 5000, balance: -2000 }).payments).toBe(3000);
  });

  it("reports money already received as negative", () => {
    expect(explainBalance({ paid: 5000, share: 1000, balance: 1000 }).payments).toBe(-3000);
  });
});

describe("groupCurrencies", () => {
  it("is the group's own currency when there is nothing else", () => {
    expect(groupCurrencies("PEN", [], undefined)).toEqual(["PEN"]);
  });

  it("lists every currency spent or owed, the group's first", () => {
    const expenses = [expense("dollars", [["me", 100]], [["me", 100]], { currencyCode: "USD" })];

    expect(
      groupCurrencies("PEN", expenses, [{ memberId: "me", currency: "PEN", amountMinor: 0 }]),
    ).toEqual(["PEN", "USD"]);
  });

  it("treats an expense without a currency as the group's", () => {
    const legacy = expense("legacy", [["me", 100]], [["me", 100]], { currencyCode: undefined });

    expect(groupCurrencies("PEN", [legacy], undefined)).toEqual(["PEN"]);
  });
});
