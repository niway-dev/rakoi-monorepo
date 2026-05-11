import { describe, it, expect } from "vitest";
import { recurringBillEntryTable } from "../recurring-bill-entry";

describe("recurringBillEntryTable schema", () => {
  it("has amountOverride column", () => {
    expect(recurringBillEntryTable.amountOverride).toBeDefined();
  });

  it("has note column", () => {
    expect(recurringBillEntryTable.note).toBeDefined();
  });
});
