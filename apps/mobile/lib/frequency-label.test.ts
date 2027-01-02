import { describe, expect, it } from "vitest";

import { es } from "@/i18n/es";

import { frequencyLabel } from "./frequency-label";

describe("frequencyLabel", () => {
  it.each(["weekly", "biweekly", "monthly", "yearly"] as const)("names %s", (frequency) => {
    expect(frequencyLabel(frequency, es)).toBe(es.wallet.frequencies[frequency]);
  });

  it("has no name for a frequency it does not know", () => {
    expect(frequencyLabel("daily", es)).toBeNull();
  });
});
