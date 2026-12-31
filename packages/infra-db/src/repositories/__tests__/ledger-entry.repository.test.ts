import { describe, expect, it } from "vitest";
import { utcMonthBounds } from "../ledger-entry.repository";

describe("utcMonthBounds", () => {
  it("builds month boundaries in UTC regardless of local timezone", () => {
    const { start, end } = utcMonthBounds("2026-03");

    expect(start.toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-04-01T00:00:00.000Z");
  });

  it("rolls the end boundary into the next year for December", () => {
    const { start, end } = utcMonthBounds("2026-12");

    expect(start.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(end.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});
