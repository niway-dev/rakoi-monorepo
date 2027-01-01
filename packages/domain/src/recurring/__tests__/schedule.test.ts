import { describe, expect, it } from "vitest";
import {
  dueDateAfter,
  dueDateOnOrAfter,
  firstChargeDate,
  utcDay,
  type RecurringSchedule,
} from "../schedule";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const iso = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

const schedule = (frequency: string, billingDay: number, startDate: string): RecurringSchedule => ({
  frequency,
  billingDay,
  startDate: day(startDate),
});

/** The next `count` due dates from the start date. */
const series = (s: RecurringSchedule, count: number) => {
  const dates: (string | null)[] = [];
  let date = dueDateOnOrAfter(s, s.startDate);
  for (let i = 0; i < count && date; i++) {
    dates.push(iso(date));
    date = dueDateAfter(s, date);
  }
  return dates;
};

describe("utcDay", () => {
  it("keeps the UTC calendar day whatever the hour", () => {
    expect(utcDay(new Date("2027-03-05T23:59:59.999Z")).toISOString()).toBe(
      "2027-03-05T00:00:00.000Z",
    );
  });
});

describe("monthly", () => {
  it("clamps to the last day of a short month without drifting", () => {
    expect(series(schedule("monthly", 31, "2027-01-31"), 4)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
    ]);
  });

  it("uses February 29 in a leap year", () => {
    expect(series(schedule("monthly", 30, "2028-01-30"), 3)).toEqual([
      "2028-01-30",
      "2028-02-29",
      "2028-03-30",
    ]);
  });

  it("crosses a year", () => {
    expect(series(schedule("monthly", 15, "2027-11-15"), 3)).toEqual([
      "2027-11-15",
      "2027-12-15",
      "2028-01-15",
    ]);
  });

  it("waits for next month when the billing day is before the start date", () => {
    expect(iso(dueDateOnOrAfter(schedule("monthly", 1, "2027-01-03"), day("2027-01-03")))).toBe(
      "2027-02-01",
    );
  });

  it("never falls before the start date", () => {
    expect(iso(dueDateOnOrAfter(schedule("monthly", 5, "2027-06-05"), day("2027-01-01")))).toBe(
      "2027-06-05",
    );
  });
});

describe("weekly and biweekly", () => {
  it("counts weeks from the start date and ignores the billing day", () => {
    expect(series(schedule("weekly", 1, "2027-12-22"), 3)).toEqual([
      "2027-12-22",
      "2027-12-29",
      "2028-01-05",
    ]);
  });

  it("counts two weeks across a leap day", () => {
    expect(series(schedule("biweekly", 28, "2028-02-21"), 3)).toEqual([
      "2028-02-21",
      "2028-03-06",
      "2028-03-20",
    ]);
  });

  it("finds the next date in the middle of a period", () => {
    const s = schedule("weekly", 1, "2027-01-04");

    expect(iso(dueDateOnOrAfter(s, day("2027-01-19")))).toBe("2027-01-25");
    expect(iso(dueDateOnOrAfter(s, day("2027-01-18")))).toBe("2027-01-18");
    expect(iso(dueDateAfter(s, day("2027-01-18")))).toBe("2027-01-25");
  });
});

describe("yearly", () => {
  it("uses the start month and clamps February 29", () => {
    expect(series(schedule("yearly", 29, "2028-02-29"), 5)).toEqual([
      "2028-02-29",
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ]);
  });

  it("waits a year when this year's date has passed", () => {
    expect(iso(dueDateOnOrAfter(schedule("yearly", 10, "2027-03-10"), day("2027-03-11")))).toBe(
      "2028-03-10",
    );
  });
});

describe("a schedule that cannot be read", () => {
  it("has no due date", () => {
    expect(dueDateOnOrAfter(schedule("daily", 1, "2027-01-01"), day("2027-01-01"))).toBeNull();
    expect(dueDateAfter(schedule("daily", 1, "2027-01-01"), day("2027-01-01"))).toBeNull();
    expect(
      firstChargeDate(
        { frequency: "monthly", billingDay: 1, startDate: new Date("nope") },
        day("2027-01-01"),
      ),
    ).toBeNull();
  });
});

describe("firstChargeDate", () => {
  const today = day("2027-01-05");

  it("is the first due date on or after a start date still to come", () => {
    expect(iso(firstChargeDate(schedule("monthly", 1, "2027-01-20"), today))).toBe("2027-02-01");
  });

  it("is the start date when it is today", () => {
    expect(iso(firstChargeDate(schedule("monthly", 5, "2027-01-05"), today))).toBe("2027-01-05");
  });

  it("keeps yesterday, which an evening west of UTC calls today", () => {
    expect(iso(firstChargeDate(schedule("weekly", 4, "2027-01-04"), today))).toBe("2027-01-04");
  });

  it("charges only the cycle in progress of a start date long past", () => {
    expect(iso(firstChargeDate(schedule("monthly", 1, "2026-03-01"), today))).toBe("2027-01-01");
    expect(iso(firstChargeDate(schedule("weekly", 1, "2026-03-04"), today))).toBe("2026-12-30");
  });
});
