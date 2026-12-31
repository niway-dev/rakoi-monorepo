import { describe, expect, it } from "vitest";
import {
  buildBill,
  buildEntry,
  categoriesFor,
  categoryFor,
  type WalletFields,
} from "../wallet-model";

const fields = (over: Partial<WalletFields> = {}): WalletFields => ({
  type: "expense",
  amount: "84.50",
  currency: "PEN",
  category: null,
  description: "  Almuerzo  ",
  day: "2026-12-31",
  note: "",
  monthDay: null,
  ...over,
});

describe("wallet categories", () => {
  it("offers what the old dialogs offered, without the group one", () => {
    expect(categoriesFor("income")).toEqual(["salary", "freelance", "income_other"]);
    expect(categoriesFor("expense")).toEqual([
      "food",
      "transport",
      "entertainment",
      "health",
      "housing",
      "utilities",
      "services",
      "expense_other",
    ]);
  });

  it("falls back to other when nothing fitting the type is chosen", () => {
    expect(categoryFor("expense", null)).toBe("expense_other");
    expect(categoryFor("income", null)).toBe("income_other");
    expect(categoryFor("income", "food")).toBe("income_other");
    expect(categoryFor("expense", "food")).toBe("food");
  });
});

describe("buildEntry", () => {
  it("builds an expense entry, dated midnight UTC of the picked day", () => {
    expect(buildEntry(fields())).toEqual({
      type: "expense",
      amount: 8450,
      currency: "PEN",
      category: "expense_other",
      description: "Almuerzo",
      date: new Date("2026-12-31T00:00:00.000Z"),
      note: undefined,
    });
  });

  it("builds an income entry with its category, currency and note", () => {
    const entry = buildEntry(
      fields({ type: "income", currency: "USD", category: "freelance", note: " Saldo " }),
    );
    expect(entry).toMatchObject({
      type: "income",
      currency: "USD",
      category: "freelance",
      note: "Saldo",
    });
  });

  it("builds nothing without a description or an amount", () => {
    expect(buildEntry(fields({ description: "  " }))).toBeNull();
    expect(buildEntry(fields({ amount: "0" }))).toBeNull();
    expect(buildEntry(fields({ amount: "" }))).toBeNull();
  });
});

describe("buildBill", () => {
  it("builds an active monthly bill on the day of the month of the date", () => {
    expect(buildBill(fields({ day: "2026-12-31" }))).toEqual({
      name: "Almuerzo",
      amount: 8450,
      currency: "PEN",
      category: "expense_other",
      dueDayOfMonth: 31,
      active: true,
    });
  });

  it("takes the day that was chosen over the date's", () => {
    expect(buildBill(fields({ monthDay: 1 }))?.dueDayOfMonth).toBe(1);
  });

  it("builds nothing without a name or an amount", () => {
    expect(buildBill(fields({ description: "" }))).toBeNull();
    expect(buildBill(fields({ amount: "." }))).toBeNull();
  });
});
