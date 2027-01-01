import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import { buildEntryInput } from "./entry-input";

const date = "2026-12-30T00:00:00.000Z";

describe("buildEntryInput", () => {
  it("builds an expense with the currency, category and day chosen", () => {
    expect(
      buildEntryInput(
        {
          type: "expense",
          amount: "18,5",
          currency: "EUR",
          category: "food",
          description: " Taxi ",
          date,
        },
        es,
      ),
    ).toEqual({
      input: {
        type: "expense",
        amount: 1850,
        currency: "EUR",
        category: "food",
        description: "Taxi",
        date,
      },
    });
  });

  it("keeps the income category and reads exponent-0 currencies", () => {
    const result = buildEntryInput(
      {
        type: "income",
        amount: "1200",
        currency: "JPY",
        category: "salary",
        description: "Sueldo",
        date,
      },
      es,
    );
    expect(result).toMatchObject({ input: { type: "income", amount: 1200, category: "salary" } });
    expect(
      buildEntryInput(
        {
          type: "expense",
          amount: "1500",
          currency: "CLP",
          category: "transport",
          description: "Metro",
          date,
        },
        es,
      ),
    ).toMatchObject({ input: { amount: 1500, currency: "CLP" } });
  });

  it("asks for the missing piece", () => {
    const expense = {
      type: "expense" as const,
      currency: "PEN",
      category: "food",
      description: "Taxi",
      date,
    };
    expect(buildEntryInput({ ...expense, amount: "" }, es)).toEqual({
      error: "Ingresa un monto mayor a 0.",
    });
    expect(buildEntryInput({ ...expense, amount: "5", description: " " }, es)).toEqual({
      error: "Escribe de qué es.",
    });
    expect(buildEntryInput({ ...expense, amount: "" }, en)).toEqual({
      error: "Enter an amount greater than 0.",
    });
    expect(buildEntryInput({ ...expense, amount: "5", description: " " }, en)).toEqual({
      error: "Write what it is for.",
    });
  });
});
