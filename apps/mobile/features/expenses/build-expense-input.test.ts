import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { centsToInput, currencyExponent, parseAmountToCents } from "@/lib/format";
import {
  buildPayers,
  buildSplits,
  evenSplitMembers,
  expenseDraftFromParams,
  expenseFormCurrency,
  parseMemberAmounts,
  resolveSplitMode,
  validateSplit,
  type SplitInputs,
} from "./build-expense-input";

const IDS = ["a", "b", "c"];

function inputs(over: Partial<SplitInputs>): SplitInputs {
  return {
    splitMode: "even",
    cents: 900,
    memberIds: IDS,
    selectedIds: IDS,
    amountsCents: {},
    extrasMap: new Map(),
    currency: "PEN",
    ...over,
  };
}

describe("evenSplitMembers", () => {
  it("includes everyone in a new expense, except who was tapped out", () => {
    expect(evenSplitMembers({ memberIds: IDS, toggledIds: [] })).toEqual(IDS);
    expect(evenSplitMembers({ memberIds: IDS, toggledIds: ["b"] })).toEqual(["a", "c"]);
  });

  it("includes a member who joins while a new expense is being written", () => {
    expect(evenSplitMembers({ memberIds: [...IDS, "d"], toggledIds: ["b"] })).toEqual([
      "a",
      "c",
      "d",
    ]);
  });

  it("keeps an edited expense between the people it was split with", () => {
    const originalIds = ["a", "b"];
    expect(evenSplitMembers({ memberIds: [...IDS, "d"], originalIds, toggledIds: [] })).toEqual([
      "a",
      "b",
    ]);
    expect(evenSplitMembers({ memberIds: IDS, originalIds, toggledIds: ["a", "c"] })).toEqual([
      "b",
      "c",
    ]);
  });
});

describe("resolveSplitMode", () => {
  it("keeps amounts/extras and defaults everything else to even", () => {
    expect(resolveSplitMode("amounts")).toBe("amounts");
    expect(resolveSplitMode("extras")).toBe("extras");
    expect(resolveSplitMode("even")).toBe("even");
    expect(resolveSplitMode(undefined)).toBe("even");
    expect(resolveSplitMode(null)).toBe("even");
    expect(resolveSplitMode("garbage")).toBe("even");
  });
});

describe("buildSplits", () => {
  it("even: divides among the selected members only", () => {
    const splits = buildSplits(inputs({ splitMode: "even", cents: 900, selectedIds: ["a", "b"] }));
    expect(splits).toEqual([
      { memberId: "a", amount: 450 },
      { memberId: "b", amount: 450 },
    ]);
  });

  it("amounts: keeps only members with a positive amount", () => {
    const splits = buildSplits(
      inputs({ splitMode: "amounts", cents: 1000, amountsCents: { a: 600, b: 400, c: 0 } }),
    );
    expect(splits).toEqual([
      { memberId: "a", amount: 600 },
      { memberId: "b", amount: 400 },
    ]);
  });

  it("extras: shared pool split evenly + each member's extra, summing to total", () => {
    const splits = buildSplits(
      inputs({ splitMode: "extras", cents: 1000, extrasMap: new Map([["a", 100]]) }),
    );
    expect(splits.reduce((s, x) => s + x.amount, 0)).toBe(1000);
    const a = splits.find((s) => s.memberId === "a")!;
    expect(a.extraAmount).toBe(100);
  });
});

describe("validateSplit", () => {
  it("rejects a non-positive total", () => {
    expect(validateSplit(inputs({ cents: 0 }), es).valid).toBe(false);
  });

  it("even: needs at least one selected member", () => {
    expect(validateSplit(inputs({ splitMode: "even", selectedIds: [] }), es).valid).toBe(false);
    expect(validateSplit(inputs({ splitMode: "even", selectedIds: ["a"] }), es).valid).toBe(true);
  });

  it("amounts: must sum to the total to the céntimo, with a helpful message otherwise", () => {
    expect(
      validateSplit(inputs({ splitMode: "amounts", cents: 1000, amountsCents: { a: 1000 } }), es)
        .valid,
    ).toBe(true);

    const short = validateSplit(
      inputs({ splitMode: "amounts", cents: 1000, amountsCents: { a: 600 } }),
      es,
    );
    expect(short.valid).toBe(false);
    expect(short.message).toBe("Faltan S/ 4.00 por asignar.");

    const byOne = validateSplit(
      inputs({ splitMode: "amounts", cents: 1000, amountsCents: { a: 500, b: 499 } }),
      es,
    );
    expect(byOne).toEqual({ valid: false, message: "Faltan S/ 0.01 por asignar." });

    const over = validateSplit(
      inputs({ splitMode: "amounts", cents: 1000, amountsCents: { a: 1200 } }),
      es,
    );
    expect(over.valid).toBe(false);
    expect(over.message).toBe("Te pasaste por S/ 2.00.");
  });

  it("extras: total extras cannot equal or exceed the total", () => {
    expect(
      validateSplit(
        inputs({ splitMode: "extras", cents: 1000, extrasMap: new Map([["a", 1000]]) }),
        es,
      ).valid,
    ).toBe(false);
    expect(
      validateSplit(
        inputs({ splitMode: "extras", cents: 1000, extrasMap: new Map([["a", 200]]) }),
        es,
      ).valid,
    ).toBe(true);
  });
});

describe("buildPayers", () => {
  const two = [
    { memberId: "a", displayName: "A", amount: 600 },
    { memberId: "b", displayName: "B", amount: 300 },
  ];

  it("charges the whole amount to the chosen payer", () => {
    expect(buildPayers({ cents: 900, payerId: "a" })).toEqual([{ memberId: "a", amount: 900 }]);
  });

  it("keeps several payers when neither the payer nor the amount changed", () => {
    expect(buildPayers({ cents: 900, payerId: null, initial: two })).toEqual([
      { memberId: "a", amount: 600 },
      { memberId: "b", amount: 300 },
    ]);
  });

  it("asks who paid when the amount of a shared payment changes", () => {
    expect(buildPayers({ cents: 1000, payerId: null, initial: two })).toBeNull();
  });
});

describe("parseMemberAmounts", () => {
  it("parses custom amounts and extras with the currency exponent", () => {
    expect(parseMemberAmounts({ a: "1200", b: "500.5" }, ["a", "b", "c"], 2)).toEqual({
      a: 120000,
      b: 50050,
      c: 0,
    });
    expect(parseMemberAmounts({ a: "1200", b: "500" }, ["a", "b"], 0)).toEqual({
      a: 1200,
      b: 500,
    });
    expect(parseMemberAmounts({ a: "1500" }, ["a", "b"], 0)).toEqual({ a: 1500, b: 0 });
  });
});

describe("expenseDraftFromParams", () => {
  it("prefills the amount and description sent by Agregar", () => {
    expect(expenseDraftFromParams({ amount: "24,5", description: "Mercado" })).toEqual({
      amount: "24.5",
      description: "Mercado",
    });
  });

  it("prefills exponent-0 currencies without inventing decimals", () => {
    expect(expenseDraftFromParams({ amount: "1.200", description: "Mercado" }, 0)).toEqual({
      amount: "1200",
      description: "Mercado",
    });
    expect(expenseDraftFromParams({ amount: "1500", description: "Almuerzo" }, 0)).toEqual({
      amount: "1500",
      description: "Almuerzo",
    });
  });

  it("returns nothing when neither param is present", () => {
    expect(expenseDraftFromParams({})).toBeUndefined();
  });

  it("takes the first value of a repeated param", () => {
    expect(expenseDraftFromParams({ amount: ["10", "20"], description: ["Taxi", "Cena"] })).toEqual(
      { amount: "10", description: "Taxi" },
    );
  });
});

describe("expenseFormCurrency", () => {
  it("edits a yen expense in a sol group as yen without decimals", () => {
    const currency = expenseFormCurrency({ currencyCode: "JPY" }, "PEN");
    expect(currency).toBe("JPY");
    const decimals = currencyExponent(currency);
    const prefilled = centsToInput(1500, decimals);
    expect(prefilled).toBe("1500");
    expect(parseAmountToCents(prefilled, decimals)).toBe(1500);
  });

  it("edits a dollar expense in a yen group with two decimals", () => {
    const currency = expenseFormCurrency({ currencyCode: "USD" }, "JPY");
    expect(currency).toBe("USD");
    const decimals = currencyExponent(currency);
    const prefilled = centsToInput(2000, decimals);
    expect(prefilled).toBe("20.00");
    expect(parseAmountToCents(prefilled, decimals)).toBe(2000);
  });

  it("uses the group currency for a new expense", () => {
    expect(expenseFormCurrency(undefined, "JPY")).toBe("JPY");
  });
});
