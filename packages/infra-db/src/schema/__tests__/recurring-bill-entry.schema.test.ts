import { describe, it, expect } from "vitest";
import { recurringBillEntryTable } from "../recurring-bill-entry";
import { recurringBillTable } from "../recurring-bill";
import { ledgerEntryTable } from "../ledger-entry";

describe("recurringBillEntryTable schema", () => {
  it("has amountOverride column", () => {
    expect(recurringBillEntryTable.amountOverride).toBeDefined();
  });

  it("has note column", () => {
    expect(recurringBillEntryTable.note).toBeDefined();
  });

  it("has deletedAt column", () => {
    expect(recurringBillEntryTable.deletedAt).toBeDefined();
  });
});

describe("recurringBillTable schema", () => {
  it("has deletedAt column", () => {
    expect(recurringBillTable.deletedAt).toBeDefined();
  });
});

describe("ledgerEntryTable schema", () => {
  it("has deletedAt column", () => {
    expect(ledgerEntryTable.deletedAt).toBeDefined();
  });
});
