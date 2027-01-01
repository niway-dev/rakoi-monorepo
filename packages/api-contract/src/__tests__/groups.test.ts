import { describe, expect, it } from "vitest";
import { SUPPORTED_CURRENCIES } from "@rakoi/domain/money";
import { expenseRowSchema, groupsContract } from "../groups.contract";

const row = {
  id: "e-1",
  description: "Parrilla",
  amount: 12000,
  splitType: "even",
  createdAt: "2026-12-30T12:00:00.000Z",
  paidBy: [{ memberId: "m-1", displayName: "Andrea", amount: 12000 }],
  splits: [{ memberId: "m-1", displayName: "Andrea", amount: 12000, extraAmount: 0 }],
};

describe("groups.contract expense row", () => {
  it("keeps the currency of each expense, so screens never relabel an amount", () => {
    expect(expenseRowSchema.parse({ ...row, currencyCode: "USD" }).currencyCode).toBe("USD");
  });

  it("accepts a row from an API that does not send the currency yet", () => {
    expect(expenseRowSchema.parse(row).currencyCode).toBeUndefined();
  });
});

describe("groups.contract createGroup input", () => {
  const inputSchema = groupsContract.createGroup["~orpc"].inputSchema!;

  it("accepts every supported currency and keeps it optional", () => {
    expect(inputSchema.safeParse({ name: "Cusco" }).success).toBe(true);
    for (const currencyCode of SUPPORTED_CURRENCIES) {
      expect(inputSchema.safeParse({ name: "Cusco", currencyCode }).success).toBe(true);
    }
  });

  it.each(["BTC", "pen", ""])("rejects unsupported currency %j", (currencyCode) => {
    expect(inputSchema.safeParse({ name: "Cusco", currencyCode }).success).toBe(false);
  });
});
