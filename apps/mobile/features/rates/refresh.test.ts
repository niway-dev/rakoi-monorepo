import { describe, expect, it } from "vitest";

import { refreshWithRates } from "./refresh";

describe("refreshWithRates", () => {
  it("refetches the screen data and the latest rates together", async () => {
    const calls: string[] = [];
    const result = await refreshWithRates(
      async () => {
        calls.push("data");
        return "data";
      },
      async () => {
        calls.push("rates");
        return "rates";
      },
    );
    expect(calls).toEqual(["data", "rates"]);
    expect(result).toEqual(["data", "rates"]);
  });
});
