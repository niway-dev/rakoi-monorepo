import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import {
  ADD_CURRENCIES,
  OTHER_ADD_CURRENCIES,
  buildGroupExpenseInput,
  buildMonthlyBillInput,
  categoriesFor,
  categoryLabel,
  dayOfMonth,
  defaultCategory,
  parseAddParams,
  pickerMonths,
} from "./add-input";

describe("parseAddParams", () => {
  it("opens on a plain expense when there are no params", () => {
    expect(parseAddParams({})).toEqual({ type: "expense", groupId: null, monthly: false });
  });

  it("reads the chosen type, group and monthly repeat", () => {
    expect(parseAddParams({ type: "income", groupId: "g1", repeat: "month" })).toEqual({
      type: "income",
      groupId: "g1",
      monthly: true,
    });
    expect(parseAddParams({ type: ["income", "expense"], repeat: "week" })).toEqual({
      type: "income",
      groupId: null,
      monthly: false,
    });
  });
});

describe("currencies and categories", () => {
  it("offers the supported currencies and leaves out JPY and CLP", () => {
    expect(ADD_CURRENCIES).toEqual(["PEN", "USD", "EUR"]);
    expect(OTHER_ADD_CURRENCIES).toEqual(["MXN", "COP", "BRL", "ARS", "GBP"]);
    expect([...ADD_CURRENCIES, ...OTHER_ADD_CURRENCIES]).not.toContain("JPY");
    expect([...ADD_CURRENCIES, ...OTHER_ADD_CURRENCIES]).not.toContain("CLP");
  });

  it("lists the categories of each type without group expenses", () => {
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
    expect(categoriesFor("income")).toEqual(["salary", "freelance", "income_other"]);
    expect(defaultCategory("expense")).toBe("food");
    expect(defaultCategory("income")).toBe("salary");
  });

  it("labels every category in both languages", () => {
    for (const category of [...categoriesFor("expense"), ...categoriesFor("income")]) {
      expect(categoryLabel(category, es)).not.toBe(category);
      expect(categoryLabel(category, en)).not.toBe(category);
    }
    expect(categoryLabel("food", es)).toBe("Comida");
    expect(categoryLabel("food", en)).toBe("Food");
    expect(categoryLabel("unknown", es)).toBe("unknown");
  });
});

describe("date picker", () => {
  it("lists the current month and the previous one as date-only values", () => {
    const months = pickerMonths(new Date(2026, 0, 15, 20, 0));
    expect(months.map((m) => [m.year, m.month])).toEqual([
      [2026, 0],
      [2025, 11],
    ]);
    expect(months[0]!.days).toHaveLength(31);
    expect(months[0]!.days[0]).toBe("2026-01-01T00:00:00.000Z");
    expect(months[0]!.days[30]).toBe("2026-01-31T00:00:00.000Z");
    expect(months[1]!.days).toHaveLength(31);
    expect(months[1]!.days[0]).toBe("2025-12-01T00:00:00.000Z");
  });

  it("stops at the real end of February", () => {
    expect(pickerMonths(new Date(2028, 1, 10))[0]!.days).toHaveLength(29);
    expect(pickerMonths(new Date(2026, 1, 10))[0]!.days).toHaveLength(28);
    expect(pickerMonths(new Date(2026, 2, 10))[1]!.days).toHaveLength(28);
  });

  it("reads the chosen day in UTC, never shifted by the device timezone", () => {
    expect(dayOfMonth("2026-12-30T00:00:00.000Z")).toBe(30);
    expect(dayOfMonth("2027-01-01T00:00:00.000Z")).toBe(1);
  });
});

describe("buildGroupExpenseInput", () => {
  it("builds an even split for the current member and lets the server divide it", () => {
    const result = buildGroupExpenseInput(
      {
        groupId: "g1",
        description: " Cena ",
        amount: "120,5",
        currency: "PEN",
        currentMemberId: "m1",
      },
      es,
    );
    expect(result).toEqual({
      input: {
        groupId: "g1",
        description: "Cena",
        amount: 12050,
        splitType: "even",
        payers: [{ memberId: "m1", amount: 12050 }],
      },
    });
    expect(result.input && "splits" in result.input).toBe(false);
  });

  it("reads the exponent of the group currency", () => {
    expect(
      buildGroupExpenseInput(
        {
          groupId: "g1",
          description: "Café",
          amount: "1200",
          currency: "JPY",
          currentMemberId: "m1",
        },
        es,
      ),
    ).toMatchObject({ input: { amount: 1200 } });
  });

  it("asks for amount and description", () => {
    const base = {
      groupId: "g1",
      description: "Cena",
      amount: "120",
      currency: "PEN",
      currentMemberId: "m1",
    };
    expect(buildGroupExpenseInput({ ...base, amount: "" }, es)).toEqual({
      error: "Ingresa un monto mayor a 0.",
    });
    expect(buildGroupExpenseInput({ ...base, description: " " }, es)).toEqual({
      error: "Escribe de qué es.",
    });
    expect(buildGroupExpenseInput({ ...base, amount: "0" }, en)).toEqual({
      error: "Enter an amount greater than 0.",
    });
    expect(buildGroupExpenseInput({ ...base, description: "" }, en)).toEqual({
      error: "Write what it is for.",
    });
  });
});

describe("buildMonthlyBillInput", () => {
  it("creates a paid expense bill on the chosen day", () => {
    expect(
      buildMonthlyBillInput(
        {
          type: "expense",
          description: " Gimnasio ",
          amount: "129",
          currency: "PEN",
          category: "health",
          date: "2026-12-05T00:00:00.000Z",
        },
        es,
      ),
    ).toEqual({
      input: {
        name: "Gimnasio",
        amount: 12900,
        currency: "PEN",
        category: "health",
        type: "expense",
        dueDayOfMonth: 5,
        paidOn: "2026-12-05T00:00:00.000Z",
      },
    });
  });

  it("creates a paid income bill on the chosen day", () => {
    expect(
      buildMonthlyBillInput(
        {
          type: "income",
          description: "Sueldo",
          amount: "4200",
          currency: "PEN",
          category: "salary",
          date: "2026-12-28T00:00:00.000Z",
        },
        es,
      ),
    ).toEqual({
      input: {
        name: "Sueldo",
        amount: 420000,
        currency: "PEN",
        category: "salary",
        type: "income",
        dueDayOfMonth: 28,
        paidOn: "2026-12-28T00:00:00.000Z",
      },
    });
  });

  it("reads the exponent of the chosen currency", () => {
    expect(
      buildMonthlyBillInput(
        {
          type: "expense",
          description: "Netflix",
          amount: "12.50",
          currency: "EUR",
          category: "services",
          date: "2026-12-31T00:00:00.000Z",
        },
        es,
      ),
    ).toMatchObject({ input: { amount: 1250, dueDayOfMonth: 31 } });
  });

  it("asks for amount and description", () => {
    const base = {
      type: "expense" as const,
      description: "Gimnasio",
      amount: "129",
      currency: "PEN",
      category: "health",
      date: "2026-12-05T00:00:00.000Z",
    };
    expect(buildMonthlyBillInput({ ...base, amount: "" }, es)).toEqual({
      error: "Ingresa un monto mayor a 0.",
    });
    expect(buildMonthlyBillInput({ ...base, description: " " }, en)).toEqual({
      error: "Write what it is for.",
    });
  });
});
