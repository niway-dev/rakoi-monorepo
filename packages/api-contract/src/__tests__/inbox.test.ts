import { describe, expect, it } from "vitest";
import { inboxContract } from "../inbox.contract";

const input = inboxContract.getPendingCount["~orpc"].inputSchema!;
const accepts = (value: unknown) => input.safeParse(value).success;

describe("inbox.getPendingCount input", () => {
  it("takes the person's day", () => {
    expect(accepts({ today: "2026-12-31" })).toBe(true);
    expect(accepts({ today: "2028-02-29" })).toBe(true);
  });

  it("refuses anything that is not a day of the calendar", () => {
    for (const today of ["2026-12", "2026-13-01", "2026-02-30", "31/12/2026", ""]) {
      expect(accepts({ today }), today).toBe(false);
    }
    expect(accepts({})).toBe(false);
  });
});
