import { describe, expect, it } from "vitest";
import {
  billsOfMonth,
  comingUp,
  currencyTotals,
  dueLine,
  entryDay,
  entryName,
  monthName,
  monthTitle,
  movementsOf,
  paidDay,
  parseMonth,
  shiftMonth,
  oneStop,
} from "../month-model";
import { billRow, entryRow, paidRow, pendingRow } from "./fixtures";

const utc = (iso: string) => iso.slice(0, 10);

describe("the month in the address", () => {
  it("takes only a real YYYY-MM", () => {
    expect(parseMonth("2026-12")).toBe("2026-12");
    for (const bad of ["2026-13", "2026-00", "26-01", "december", "", 202612, undefined, null]) {
      expect(parseMonth(bad)).toBeUndefined();
    }
  });

  // Year 50 reads back from the server as 1950, and past 9999 there is no next month.
  it("takes no year outside 1900 to 2100", () => {
    expect(parseMonth("1900-01")).toBe("1900-01");
    expect(parseMonth("2100-12")).toBe("2100-12");
    for (const out of ["0050-01", "1899-12", "2101-01", "9999-12"]) {
      expect(parseMonth(out)).toBeUndefined();
    }
  });

  it("moves across a year", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-03", -1)).toBe("2026-02");
  });

  it("is named in the app's language", () => {
    expect(monthTitle("2026-12", "es")).toBe("Diciembre 2026");
    expect(monthTitle("2026-12", "en")).toBe("December 2026");
    expect(monthName("2026-12", "es")).toBe("diciembre");
    expect(monthName("2026-12", "en")).toBe("December");
  });
});

describe("totals", () => {
  it("reads the server's rows, soles first", () => {
    expect(
      currencyTotals([
        { currency: "EUR", totalIn: 0, totalOut: 500 },
        { currency: "PEN", totalIn: 420000, totalOut: 1850 },
        { currency: "USD", totalIn: 85000, totalOut: 1499 },
      ]),
    ).toEqual([
      { currency: "PEN", in: 420000, out: 1850, net: 418150 },
      { currency: "EUR", in: 0, out: 500, net: -500 },
      { currency: "USD", in: 85000, out: 1499, net: 83501 },
    ]);
  });

  it("is zero soles for a month with nothing, and has no soles when all is dollars", () => {
    expect(currencyTotals([])).toEqual([{ currency: "PEN", in: 0, out: 0, net: 0 }]);
    expect(currencyTotals([{ currency: "USD", totalIn: 0, totalOut: 100 }])).toEqual([
      { currency: "USD", in: 0, out: 100, net: -100 },
    ]);
  });
});

describe("movements", () => {
  const salary = entryRow({ id: "salary", type: "income" });
  const lunch = entryRow({ id: "lunch", type: "expense" });

  it("keeps what came in or what went out", () => {
    const ids = (filter: "all" | "in" | "out") =>
      movementsOf([salary, lunch], filter, utc).map((row) => row.entry.id);

    expect(ids("all").sort()).toEqual(["lunch", "salary"]);
    expect(ids("in")).toEqual(["salary"]);
    expect(ids("out")).toEqual(["lunch"]);
  });

  it("puts the newest day first, and keeps one order for a day", () => {
    const sameDay = { date: "2026-12-10T00:00:00.000Z" };
    const rows = [
      entryRow({ id: "old", date: "2026-12-01T00:00:00.000Z" }),
      entryRow({ id: "b", ...sameDay, createdAt: "2026-12-10T10:00:00.000Z" }),
      entryRow({ id: "newer", ...sameDay, createdAt: "2026-12-10T12:00:00.000Z" }),
      entryRow({ id: "a", ...sameDay, createdAt: "2026-12-10T10:00:00.000Z" }),
      entryRow({ id: "new", date: "2026-12-30T00:00:00.000Z" }),
    ];
    const order = (xs: typeof rows) => movementsOf(xs, "all", utc).map((row) => row.entry.id);

    expect(order(rows)).toEqual(["new", "newer", "a", "b", "old"]);
    expect(order([...rows].reverse())).toEqual(order(rows));
  });

  it("reads a stored day in UTC, and a group share on the local day of its instant", () => {
    const lima = (iso: string) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date(iso));

    expect(entryDay(entryRow({ date: "2026-12-10T00:00:00.000Z" }), lima)).toBe("2026-12-10");
    expect(
      entryDay(entryRow({ source: "group_expense", date: "2026-12-10T02:00:00.000Z" }), lima),
    ).toBe("2026-12-09");
  });

  it("drops the month the server writes after a bill's name", () => {
    const paid = entryRow({ source: "recurring_bill", description: "Luz — December 2026" });

    expect(entryName(paid, "2026-12")).toBe("Luz");
    // Another month's suffix, or a name a person typed, stays as it is.
    expect(entryName(paid, "2026-11")).toBe("Luz — December 2026");
    expect(entryName(entryRow({ description: "Luz — December 2026" }), "2026-12")).toBe(
      "Luz — December 2026",
    );
  });
});

describe("the month's bills", () => {
  it("counts paid bills over the ones that are not skipped", () => {
    const month = billsOfMonth({
      pendingBills: [
        pendingRow({ billEntryId: "skipped", status: "skipped", dueDate: "2026-12-01T00:00:00Z" }),
        pendingRow({ billEntryId: "late", dueDate: "2026-12-30T00:00:00Z" }),
        pendingRow({ billEntryId: "soon", dueDate: "2026-12-05T00:00:00Z" }),
        pendingRow({ billEntryId: "done", status: "confirmed" }),
      ],
      paidBills: [
        paidRow({ billEntryId: "rent", paidAt: "2026-12-01T12:00:00Z" }),
        paidRow({ billEntryId: "phone", paidAt: "2026-12-12T12:00:00Z" }),
      ],
    });

    expect(month.open.map((bill) => bill.billEntryId)).toEqual(["soon", "late", "skipped"]);
    expect(month.paid.map((bill) => bill.billEntryId)).toEqual(["phone", "rent"]);
    expect({ paid: month.paid.length, total: month.total }).toEqual({ paid: 2, total: 4 });
  });

  // A bill added as already paid stores the day picked; a payment, the moment.
  it("reads the day a bill was paid, picked or stamped", () => {
    const lima = (iso: string) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date(iso));

    expect(paidDay("2026-12-10T00:00:00.000Z", lima)).toBe("2026-12-10");
    expect(paidDay("2026-12-10T02:00:00.000Z", lima)).toBe("2026-12-09");
  });

  it("says when a bill is due, or since when it is late", () => {
    const line = (dueDate: string) => dueLine(`${dueDate}T00:00:00.000Z`, "2026-12-31");

    expect(line("2026-12-29")).toEqual({ state: "overdueOn", day: "2026-12-29" });
    expect(line("2026-12-30").state).toBe("overdueYesterday");
    expect(line("2026-12-31").state).toBe("dueToday");
    expect(line("2027-01-01").state).toBe("dueTomorrow");
    expect(line("2027-01-05").state).toBe("dueOn");
  });

  it("names the first two active bills of the next month, on a day that month has", () => {
    expect(
      comingUp(
        [
          billRow({ name: "Gym", dueDayOfMonth: 31 }),
          billRow({ name: "Phone", dueDayOfMonth: 30 }),
          billRow({ name: "Paused", dueDayOfMonth: 1, active: false }),
          billRow({ name: "Water", dueDayOfMonth: 31 }),
        ],
        "2027-01",
      ),
    ).toEqual([
      { name: "Gym", day: "2027-02-28" },
      { name: "Phone", day: "2027-02-28" },
    ]);
  });
});

describe("oneStop", () => {
  // Spanish short months end in a dot: "2 ene." followed by the sentence's own.
  it("ends a sentence on one dot when its last word brought one", () => {
    expect(oneStop("Lo que viene: Música el 2 ene..")).toBe("Lo que viene: Música el 2 ene.");
    expect(oneStop("Coming up: Música on Jan 2.")).toBe("Coming up: Música on Jan 2.");
  });
});
