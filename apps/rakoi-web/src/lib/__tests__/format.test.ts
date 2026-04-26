import { describe, it, expect } from "vitest";
import { formatDate } from "../format";

describe("formatDate", () => {
  it("formats a date in es-PE locale: short month + numeric day", () => {
    // Use mid-day UTC to avoid timezone-flips on the date boundary.
    const date = new Date("2026-04-08T12:00:00Z");
    const formatted = formatDate(date);
    expect(formatted.toLowerCase()).toContain("abr");
    expect(formatted).toContain("8");
  });
});
