import { describe, it, expect } from "vitest";
import {
  LEDGER_ENTRY_STATUS,
  LEDGER_ENTRY_STATUS_VALUES,
  isValidLedgerEntryStatus,
} from "../ledger";

describe("LEDGER_ENTRY_STATUS constants", () => {
  it("exposes pending, confirmed, skipped", () => {
    expect(LEDGER_ENTRY_STATUS).toEqual({
      PENDING: "pending",
      CONFIRMED: "confirmed",
      SKIPPED: "skipped",
    });
  });

  it("LEDGER_ENTRY_STATUS_VALUES contains all three statuses", () => {
    expect(LEDGER_ENTRY_STATUS_VALUES).toContain("pending");
    expect(LEDGER_ENTRY_STATUS_VALUES).toContain("confirmed");
    expect(LEDGER_ENTRY_STATUS_VALUES).toContain("skipped");
  });
});

describe("isValidLedgerEntryStatus", () => {
  it("accepts all valid statuses", () => {
    expect(isValidLedgerEntryStatus("pending")).toBe(true);
    expect(isValidLedgerEntryStatus("confirmed")).toBe(true);
    expect(isValidLedgerEntryStatus("skipped")).toBe(true);
  });

  it("rejects unknown status", () => {
    expect(isValidLedgerEntryStatus("unknown")).toBe(false);
    expect(isValidLedgerEntryStatus("")).toBe(false);
    expect(isValidLedgerEntryStatus("PENDING")).toBe(false);
  });
});
