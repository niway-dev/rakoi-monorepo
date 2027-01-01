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

  it("has a not-null type column defaulting to expense", () => {
    expect(recurringBillTable.type).toBeDefined();
    expect(recurringBillTable.type.notNull).toBe(true);
    expect(recurringBillTable.type.default).toBe("expense");
  });
});

describe("ledgerEntryTable schema", () => {
  it("has deletedAt column", () => {
    expect(ledgerEntryTable.deletedAt).toBeDefined();
  });
});
