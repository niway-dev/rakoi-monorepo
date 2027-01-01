import type { GroupRecurringRow } from "@rakoi/api-contract";
import { describe, expect, it } from "vitest";
import { activeCount, monthlyShare, nextDues, recurringTotals } from "../recurring-model";
import { billRow, paidRow, pendingRow, shareRow } from "./fixtures";

const share = (overrides: Partial<GroupRecurringRow> = {}) => shareRow(overrides);

describe("what repeats, added up", () => {
  it("adds my active bills and my share of the groups', in the month and the year", () => {
    const bills = [billRow({ amount: 145000 }), billRow({ id: "b-2", amount: 11240 })];
    expect(recurringTotals(bills, [share({ userShare: 2997 })])).toEqual([
      { currency: "PEN", perMonth: 159237, perYear: 1910844, own: 156240, groups: 2997 },
    ]);
  });

  it("keeps each currency apart, soles first", () => {
    const bills = [
      billRow({ amount: 1499, currency: "USD" }),
      billRow({ id: "b-2", amount: 2000 }),
    ];
    expect(recurringTotals(bills, []).map((t) => [t.currency, t.perMonth])).toEqual([
      ["PEN", 2000],
      ["USD", 1499],
    ]);
  });

  it("leaves a paused bill out", () => {
    const bills = [billRow({ amount: 1000 }), billRow({ id: "b-2", amount: 500, active: false })];
    expect(recurringTotals(bills, [])[0]?.perMonth).toBe(1000);
    expect(activeCount(bills, [share()])).toBe(2);
  });

  it("reads a group's weekly, two-weekly and yearly share as what it is", () => {
    // 52 weeks, 26 fortnights and one year: none of them is a month.
    expect(monthlyShare(share({ frequency: "weekly", userShare: 2000 }))).toBe(8667);
    expect(monthlyShare(share({ frequency: "biweekly", userShare: 2000 }))).toBe(4333);
    expect(monthlyShare(share({ frequency: "yearly", userShare: 12000 }))).toBe(1000);
    expect(monthlyShare(share({ frequency: "monthly", userShare: 2000 }))).toBe(2000);
    expect(recurringTotals([], [share({ frequency: "weekly", userShare: 2000 })])[0]).toEqual({
      currency: "PEN",
      perMonth: 8667,
      perYear: 104000,
      own: 0,
      groups: 8667,
    });
  });

  it("rounds once, on the total, so the year stays exact", () => {
    const yearly = share({ frequency: "yearly", userShare: 1000 });
    expect(recurringTotals([], [yearly, { ...yearly, configId: "c-2" }])[0]).toMatchObject({
      perMonth: 167,
      perYear: 2000,
    });
  });

  it("leaves a share of unknown frequency out of the count and the totals", () => {
    const unknown = share({ frequency: "quarterly", userShare: 5000, currency: "USD" });
    const bills = [billRow({ amount: 1000 })];
    expect(activeCount(bills, [share(), unknown])).toBe(2);
    expect(recurringTotals(bills, [unknown])).toEqual([
      { currency: "PEN", perMonth: 1000, perYear: 12000, own: 1000, groups: 0 },
    ]);
  });

  it("is zero soles when nothing repeats", () => {
    expect(recurringTotals([], [])).toEqual([
      { currency: "PEN", perMonth: 0, perYear: 0, own: 0, groups: 0 },
    ]);
  });
});

const NONE = { pendingBills: [], paidBills: [] };
const days = (rows: { name: string; day: string }[]) => rows.map((r) => [r.name, r.day]);

describe("what is coming", () => {
  it("orders each bill's next day across the end of the year, today included", () => {
    const bills = [
      billRow({ id: "a", name: "Luz", dueDayOfMonth: 30 }),
      billRow({ id: "b", name: "Alquiler", dueDayOfMonth: 1 }),
      billRow({ id: "c", name: "Gym", dueDayOfMonth: 31 }),
      billRow({ id: "d", name: "Agua", dueDayOfMonth: 1 }),
    ];
    expect(days(nextDues(bills, NONE, "2026-12-31"))).toEqual([
      ["Gym", "2026-12-31"],
      ["Agua", "2027-01-01"],
      ["Alquiler", "2027-01-01"],
      ["Luz", "2027-01-30"],
    ]);
  });

  it("falls on the last day of a month that is too short, as the server does", () => {
    const bills = [billRow({ name: "Gym", dueDayOfMonth: 31 })];
    expect(days(nextDues(bills, NONE, "2027-02-01"))).toEqual([["Gym", "2027-02-28"]]);
    expect(days(nextDues(bills, NONE, "2028-02-01"))).toEqual([["Gym", "2028-02-29"]]);
    const paid = { pendingBills: [], paidBills: [paidRow({ billId: "b-rent" })] };
    expect(days(nextDues(bills, paid, "2027-01-15"))).toEqual([["Gym", "2027-02-28"]]);
  });

  it("takes this month's day, amount and currency from the bill already written for it", () => {
    const bills = [billRow({ id: "b-luz", name: "Luz", amount: 9000, dueDayOfMonth: 5 })];
    const pendingBills = [
      pendingRow({ amount: 11240, currency: "USD", dueDate: "2026-12-30T00:00:00.000Z" }),
    ];
    expect(nextDues(bills, { pendingBills, paidBills: [] }, "2026-12-10")).toEqual([
      { billId: "b-luz", name: "Luz", day: "2026-12-30", amount: 11240, currency: "USD" },
    ]);
  });

  it.each(["skipped", "confirmed"] as const)("goes to next month once this one is %s", (status) => {
    const bills = [billRow({ id: "b-luz", amount: 9000, dueDayOfMonth: 30 })];
    const cards =
      status === "skipped"
        ? { pendingBills: [pendingRow({ status })], paidBills: [] }
        : { pendingBills: [], paidBills: [paidRow()] };
    expect(nextDues(bills, cards, "2026-12-10")).toMatchObject([
      { day: "2027-01-30", amount: 9000 },
    ]);
  });

  it("goes to next month when this month's day has passed unpaid", () => {
    const bills = [billRow({ id: "b-luz", dueDayOfMonth: 2 })];
    const pendingBills = [pendingRow({ dueDate: "2026-12-02T00:00:00.000Z" })];
    expect(days(nextDues(bills, { pendingBills, paidBills: [] }, "2026-12-10"))).toEqual([
      ["Alquiler", "2027-01-02"],
    ]);
  });

  it("lists the first four active ones", () => {
    const bills = [1, 2, 3, 4, 5, 6].map((d) =>
      billRow({ id: `b-${d}`, name: `Bill ${d}`, dueDayOfMonth: d, active: d !== 2 }),
    );
    expect(nextDues(bills, NONE, "2026-12-31").map((r) => r.billId)).toEqual([
      "b-1",
      "b-3",
      "b-4",
      "b-5",
    ]);
  });
});
