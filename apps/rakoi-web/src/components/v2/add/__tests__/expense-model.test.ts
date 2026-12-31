import { describe, expect, it } from "vitest";
import {
  amountEms,
  buildExpense,
  draftFromExpense,
  formatAmountInput,
  newDraft,
  sanitizeAmount,
  shares,
  switchSplit,
  toMinor,
  toggleMember,
  type ExpenseContext,
  type ExpenseDraft,
  type StoredExpense,
} from "../expense-model";

const context: ExpenseContext = {
  memberIds: ["me", "bob", "carla"],
  currentMemberId: "me",
  currency: "PEN",
};

const draft = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  ...newDraft(),
  amount: "100",
  description: " Cena ",
  ...over,
});

const built = (value: ExpenseDraft, over: Partial<ExpenseContext> = {}) => {
  const result = buildExpense(value, { ...context, ...over });
  if (!result.ok) throw new Error(`refused: ${result.error}`);
  return result.expense;
};

const refusal = (value: ExpenseDraft) => {
  const result = buildExpense(value, context);
  return result.ok ? null : result.error;
};

const even = [
  { memberId: "me", amount: 3334 },
  { memberId: "bob", amount: 3333 },
  { memberId: "carla", amount: 3333 },
];

describe("amounts", () => {
  it("reads what was typed as minor units of the currency", () => {
    expect(toMinor("12.5", "PEN")).toBe(1250);
    expect(toMinor("12,50", "PEN")).toBe(1250);
    expect(toMinor("12.", "PEN")).toBe(1200);
    expect(toMinor(".5", "PEN")).toBe(50);
    expect(toMinor("4500", "JPY")).toBe(4500);
    expect(toMinor("", "PEN")).toBe(0);
  });

  it("never lets a float round the money", () => {
    expect(toMinor("1.15", "PEN")).toBe(115);
    expect(toMinor("1234567.89", "PEN")).toBe(123456789);
  });

  it("accepts only what the currency can hold", () => {
    expect(sanitizeAmount("12.34", "PEN")).toBe("12.34");
    expect(sanitizeAmount("12,3", "PEN")).toBe("12,3");
    expect(sanitizeAmount("1,234.50", "PEN")).toBe("1234.50");
    expect(sanitizeAmount("12.345", "PEN")).toBeNull();
    expect(sanitizeAmount("abc", "PEN")).toBeNull();
    expect(sanitizeAmount("1234567890", "PEN")).toBeNull();
    expect(sanitizeAmount("12.5", "JPY")).toBeNull();
    expect(sanitizeAmount("1,234", "JPY")).toBe("1234");
  });

  it("writes a stored amount with the currency's decimals", () => {
    expect(formatAmountInput(4500, "PEN")).toBe("45.00");
    expect(formatAmountInput(5, "PEN")).toBe("0.05");
    expect(formatAmountInput(4500, "JPY")).toBe("4500");
  });
});

describe("new expense", () => {
  it("splits equally, giving the remainder to the first members", () => {
    expect(built(draft())).toEqual({
      description: "Cena",
      amount: 10000,
      splitType: "even",
      payers: [{ memberId: "me", amount: 10000 }],
      splits: even,
    });
  });

  it("shows the same shares it sends", () => {
    expect(shares(draft(), context)).toEqual(new Map(even.map((s) => [s.memberId, s.amount])));
  });

  it("leaves out an unchecked member", () => {
    expect(built(toggleMember(draft(), "carla", context)).splits).toEqual([
      { memberId: "me", amount: 5000 },
      { memberId: "bob", amount: 5000 },
    ]);
  });

  it("keeps at least one member checked", () => {
    let value = toggleMember(draft(), "carla", context);
    value = toggleMember(value, "bob", context);
    value = toggleMember(value, "me", context);
    expect(built(value).splits).toEqual([{ memberId: "me", amount: 10000 }]);
  });

  it("includes someone who joins while the form is open", () => {
    const value = toggleMember(draft(), "carla", context);
    const later = built(value, { memberIds: ["me", "bob", "carla", "diego"] });
    expect(later.splits.map((s) => s.memberId)).toEqual(["me", "bob", "diego"]);
  });

  it("takes another single payer", () => {
    expect(built(draft({ payer: { several: false, memberId: "bob" } })).payers).toEqual([
      { memberId: "bob", amount: 10000 },
    ]);
  });

  it("takes several payers, dropping the ones who paid nothing", () => {
    const value = draft({
      payer: { several: true, amounts: { me: "60", bob: "40", carla: "0" }, order: [] },
    });
    expect(built(value).payers).toEqual([
      { memberId: "me", amount: 6000 },
      { memberId: "bob", amount: 4000 },
    ]);
  });

  it("refuses payers that do not add up to the total", () => {
    const value = draft({ payer: { several: true, amounts: { me: "60" }, order: [] } });
    expect(refusal(value)).toBe("payerTotal");
  });

  it("refuses an expense with nobody paying", () => {
    expect(refusal(draft({ payer: { several: false, memberId: "" } }))).toBe("noPayer");
  });

  it("starts 'by amount' from an equal split that adds up", () => {
    const value = switchSplit(draft(), "amounts", context);
    expect(value.amounts).toEqual({ me: "33.34", bob: "33.33", carla: "33.33" });
    expect(built(value).splits).toEqual(even);
  });

  it("sends the amounts typed for each person", () => {
    const value = draft({ splitType: "amounts", amounts: { me: "50", bob: "50", carla: "" } });
    expect(built(value)).toMatchObject({
      splitType: "amounts",
      splits: [
        { memberId: "me", amount: 5000 },
        { memberId: "bob", amount: 5000 },
      ],
    });
  });

  it("refuses amounts that are missing or do not add up", () => {
    expect(refusal(draft({ splitType: "amounts" }))).toBe("noAmounts");
    expect(refusal(draft({ splitType: "amounts", amounts: { me: "99" } }))).toBe("splitTotal");
  });

  it("takes extras out of the shared pool", () => {
    const value = draft({ splitType: "extras", extras: { bob: "10" } });
    expect(built(value).splits).toEqual([
      { memberId: "me", amount: 3000, extraAmount: 0 },
      { memberId: "bob", amount: 4000, extraAmount: 1000 },
      { memberId: "carla", amount: 3000, extraAmount: 0 },
    ]);
  });

  it("refuses extras that leave nothing to share", () => {
    expect(refusal(draft({ splitType: "extras", extras: { bob: "100" } }))).toBe("extrasExceed");
  });

  it("splits a currency without decimals in whole units", () => {
    expect(built(draft(), { currency: "JPY" }).splits).toEqual([
      { memberId: "me", amount: 34 },
      { memberId: "bob", amount: 33 },
      { memberId: "carla", amount: 33 },
    ]);
  });
});

describe("edit", () => {
  const stored = (over: Partial<StoredExpense> = {}): StoredExpense => ({
    description: "Cena",
    amount: 10000,
    splitType: "even",
    paidBy: [{ memberId: "me", amount: 10000 }],
    splits: even,
    ...over,
  });

  const reopened = (expense: StoredExpense) => draftFromExpense(expense, context);

  it("sends the stored split back when nothing changes", () => {
    // The remainder cent sits on carla, not on the first member.
    const splits = [
      { memberId: "carla", amount: 3334 },
      { memberId: "me", amount: 3333 },
      { memberId: "bob", amount: 3333 },
    ];
    expect(built(reopened(stored({ splits }))).splits).toEqual([
      { memberId: "me", amount: 3333 },
      { memberId: "bob", amount: 3333 },
      { memberId: "carla", amount: 3334 },
    ]);
  });

  it("splits again once the amount changes", () => {
    const value = { ...reopened(stored()), amount: "90" };
    expect(built(value).splits).toEqual(even.map((s) => ({ ...s, amount: 3000 })));
  });

  it("keeps a member who was left out", () => {
    const splits = [
      { memberId: "bob", amount: 5000 },
      { memberId: "me", amount: 5000 },
    ];
    expect(built(reopened(stored({ splits }))).splits).toEqual([
      { memberId: "me", amount: 5000 },
      { memberId: "bob", amount: 5000 },
    ]);
  });

  it("keeps several payers, in the stored order", () => {
    const paidBy = [
      { memberId: "bob", amount: 6000 },
      { memberId: "me", amount: 4000 },
    ];
    const value = reopened(stored({ paidBy }));
    expect(value.payer.several).toBe(true);
    expect(built(value).payers).toEqual(paidBy);
  });

  it("keeps amounts and extras", () => {
    const amounts = [
      { memberId: "me", amount: 3000 },
      { memberId: "bob", amount: 7000 },
    ];
    expect(built(reopened(stored({ splitType: "amounts", splits: amounts })))).toMatchObject({
      splitType: "amounts",
      splits: amounts,
    });

    const extras = [
      { memberId: "me", amount: 3000, extraAmount: 0 },
      { memberId: "bob", amount: 4000, extraAmount: 1000 },
      { memberId: "carla", amount: 3000, extraAmount: 0 },
    ];
    expect(built(reopened(stored({ splitType: "extras", splits: extras })))).toMatchObject({
      splitType: "extras",
      splits: extras,
    });
  });

  it("reads the split type of an expense that does not name one", () => {
    const of = (splits: StoredExpense["splits"]) =>
      reopened(stored({ splitType: "", splits })).splitType;
    expect(of([{ memberId: "me", amount: 9000, extraAmount: 100 }])).toBe("extras");
    expect(
      of([
        { memberId: "me", amount: 5000 },
        { memberId: "bob", amount: 5000 },
      ]),
    ).toBe("even");
    expect(
      of([
        { memberId: "me", amount: 7000 },
        { memberId: "bob", amount: 3000 },
      ]),
    ).toBe("amounts");
  });

  it("drops someone who left the group and asks who paid", () => {
    const value = reopened(
      stored({
        paidBy: [{ memberId: "gone", amount: 10000 }],
        splits: [
          { memberId: "me", amount: 5000 },
          { memberId: "gone", amount: 5000 },
        ],
      }),
    );
    expect(refusal(value)).toBe("noPayer");
    expect(built({ ...value, payer: { several: false, memberId: "me" } }).splits).toEqual([
      { memberId: "me", amount: 10000 },
    ]);
  });
});

describe("an equal split nobody takes part in", () => {
  const stored: StoredExpense = {
    description: "Cena",
    amount: 10000,
    splitType: "even",
    paidBy: [{ memberId: "me", amount: 10000 }],
    splits: [
      { memberId: "gone", amount: 5000 },
      { memberId: "left", amount: 5000 },
    ],
  };

  it("is refused when everyone in the stored split has left the group", () => {
    expect(refusal(draftFromExpense(stored, context))).toBe("noSplit");
  });
});

describe("the size of the big amount", () => {
  // The field shows thousands separators once it is left, and they take room too.
  it("counts the amount as it is shown, not as it was typed", () => {
    expect(amountEms("1234567.89", "S/")).toBeCloseTo(0.55 * "1,234,567.89".length + 0.8 + 0.6);
  });

  it("keeps a short amount large", () => {
    expect(amountEms("", "S/")).toBeCloseTo(amountEms("12", "S/"));
  });
});
