import { describe, expect, it } from "vitest";
import { SUPPORTED_CURRENCIES } from "@rakoi/domain/money";
import { groupsContract } from "../groups.contract";

const createExpense = {
  groupId: "g1",
  description: "Cena",
  amount: 1000,
  payers: [{ memberId: "m1", amount: 1000 }],
};

const updateExpense = { ...createExpense, expenseId: "e1" };

const createSchema = groupsContract.createExpense["~orpc"].inputSchema!;
const updateSchema = groupsContract.updateExpense["~orpc"].inputSchema!;

describe("expense currency input", () => {
  it("lets a create choose any supported currency", () => {
    for (const currency of SUPPORTED_CURRENCIES) {
      const result = createSchema.safeParse({ ...createExpense, currencyCode: currency });
      expect(result.success).toBe(true);
    }
  });

  it("still parses a create without a currency", () => {
    expect(createSchema.safeParse(createExpense).success).toBe(true);
  });

  it("rejects a currency outside the supported list on create", () => {
    expect(createSchema.safeParse({ ...createExpense, currencyCode: "XYZ" }).success).toBe(false);
    expect(createSchema.safeParse({ ...createExpense, currencyCode: "usd" }).success).toBe(false);
  });

  it("lets an update choose any supported currency", () => {
    for (const currency of SUPPORTED_CURRENCIES) {
      const result = updateSchema.safeParse({ ...updateExpense, currencyCode: currency });
      expect(result.success).toBe(true);
    }
  });

  it("still parses an update without a currency", () => {
    expect(updateSchema.safeParse(updateExpense).success).toBe(true);
  });

  it("rejects a currency outside the supported list on update", () => {
    expect(updateSchema.safeParse({ ...updateExpense, currencyCode: "XYZ" }).success).toBe(false);
  });
});
