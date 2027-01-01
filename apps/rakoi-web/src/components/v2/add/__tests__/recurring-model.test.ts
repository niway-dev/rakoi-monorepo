import { describe, expect, it } from "vitest";
import type { ExpensePayload } from "../expense-model";
import { buildRecurring, monthDayFor, type RecurringOptions } from "../recurring-model";

const expense = (over: Partial<ExpensePayload> = {}): ExpensePayload => ({
  description: "Internet",
  amount: 9000,
  splitType: "even",
  payers: [{ memberId: "me", amount: 9000 }],
  splits: [
    { memberId: "me", amount: 3000 },
    { memberId: "bruno", amount: 3000 },
    { memberId: "diego", amount: 3000 },
  ],
  ...over,
});

const options = (over: Partial<RecurringOptions> = {}): RecurringOptions => ({
  frequency: "monthly",
  startDate: "2026-12-05",
  monthDay: null,
  memberIds: ["me", "bruno", "diego"],
  ...over,
});

describe("monthDayFor", () => {
  it("follows the start date until a day is chosen, capped at 28", () => {
    expect(monthDayFor("2026-12-05", null)).toBe(5);
    expect(monthDayFor("2026-12-31", null)).toBe(28);
    expect(monthDayFor("2026-12-31", 3)).toBe(3);
  });

  // A day chosen for a wallet bill can be past what a group item takes.
  it("caps a chosen day at 28 too", () => {
    expect(monthDayFor("2026-12-05", 31)).toBe(28);
  });
});

describe("buildRecurring", () => {
  it("leaves the members out of an equal split of everyone, so newcomers are included", () => {
    expect(buildRecurring(expense(), options())).toEqual({
      name: "Internet",
      amount: 9000,
      frequency: "monthly",
      billingDay: 5,
      splitMode: "equal",
      payerId: "me",
      startDate: "2026-12-05",
    });
  });

  it("names who takes part when not everyone does", () => {
    const config = buildRecurring(
      expense({
        splits: [
          { memberId: "me", amount: 4500 },
          { memberId: "diego", amount: 4500 },
        ],
      }),
      options(),
    );
    expect(config.splitMode).toBe("equal");
    expect(config.memberIds).toEqual(["me", "diego"]);
    expect(config).not.toHaveProperty("customSplits");
  });

  it("sends the computed shares of a split by amount", () => {
    const config = buildRecurring(
      expense({
        splitType: "amounts",
        payers: [{ memberId: "diego", amount: 9000 }],
        splits: [
          { memberId: "me", amount: 6000 },
          { memberId: "diego", amount: 3000 },
        ],
      }),
      options(),
    );
    expect(config.splitMode).toBe("custom");
    expect(JSON.parse(config.customSplits!)).toEqual({ me: 6000, diego: 3000 });
    expect(config.memberIds).toEqual(["me", "diego"]);
    expect(config.payerId).toBe("diego");
  });

  it("sends shares with their extras included, and always names the members", () => {
    const config = buildRecurring(
      expense({
        splitType: "extras",
        splits: [
          { memberId: "me", amount: 5000, extraAmount: 3000 },
          { memberId: "bruno", amount: 2000, extraAmount: 0 },
          { memberId: "diego", amount: 2000, extraAmount: 0 },
        ],
      }),
      options(),
    );
    expect(config.splitMode).toBe("custom");
    expect(JSON.parse(config.customSplits!)).toEqual({ me: 5000, bruno: 2000, diego: 2000 });
    expect(config.memberIds).toEqual(["me", "bruno", "diego"]);
  });

  it("bills a weekly one on the start date's day, whatever day was chosen for monthly", () => {
    const config = buildRecurring(
      expense(),
      options({ frequency: "weekly", startDate: "2026-12-16", monthDay: 3 }),
    );
    expect(config.frequency).toBe("weekly");
    expect(config.billingDay).toBe(16);
  });

  it("caps the billing day of a weekly one at 28", () => {
    const config = buildRecurring(
      expense(),
      options({ frequency: "weekly", startDate: "2026-12-30" }),
    );
    expect(config.billingDay).toBe(28);
  });
});
