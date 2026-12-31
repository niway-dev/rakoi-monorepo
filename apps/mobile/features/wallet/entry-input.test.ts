import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import { buildEntryInput } from "./entry-input";

const today = new Date(2026, 11, 30, 21, 15);

describe("buildEntryInput", () => {
  it("builds an expense dated on the device's day", () => {
    expect(
      buildEntryInput({ type: "expense", amount: "18.5", description: " Taxi ", today }, es),
    ).toEqual({
      input: {
        type: "expense",
        amount: 1850,
        currency: "PEN",
        category: "expense_other",
        description: "Taxi",
        date: "2026-12-30T00:00:00.000Z",
      },
    });
  });

  it("files income under its own category", () => {
    const result = buildEntryInput(
      {
        type: "income",
        amount: "4200",
        description: "Sueldo",
        today,
      },
      es,
    );
    expect(result).toMatchObject({ input: { type: "income", category: "income_other" } });
  });

  it("asks for the missing piece", () => {
    expect(
      buildEntryInput({ type: "expense", amount: "", description: "Taxi", today }, es),
    ).toEqual({ error: "Ingresa un monto mayor a 0." });
    expect(buildEntryInput({ type: "expense", amount: "5", description: " ", today }, es)).toEqual({
      error: "Escribe en qué fue.",
    });
    expect(
      buildEntryInput({ type: "expense", amount: "", description: "Taxi", today }, en),
    ).toEqual({ error: "Enter an amount greater than 0." });
    expect(buildEntryInput({ type: "expense", amount: "5", description: " ", today }, en)).toEqual({
      error: "Write what it was for.",
    });
  });
});
