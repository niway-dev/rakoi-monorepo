import { describe, expect, it } from "vitest";

import { confirmEntryBody } from "./confirm-entry";

describe("confirmEntryBody", () => {
  it("always sends the amount shown", () => {
    expect(confirmEntryBody({ entryId: "e1", amount: 11240 })).toEqual({ amount: 11240 });
  });

  it("sends a note only when there is one", () => {
    expect(confirmEntryBody({ entryId: "e1", amount: 100, note: null })).toStrictEqual({
      amount: 100,
    });
    expect(confirmEntryBody({ entryId: "e1", amount: 100, note: "" })).toStrictEqual({
      amount: 100,
    });
    expect(confirmEntryBody({ entryId: "e1", amount: 100, note: "Con mora" })).toStrictEqual({
      amount: 100,
      note: "Con mora",
    });
  });
});
