import { describe, expect, it } from "vitest";
import { balanceLabel, netByCurrency, netLabel } from "./net-summary";

const g = (currencyCode: string, userBalance: number) => ({ currencyCode, userBalance });

describe("netByCurrency", () => {
  it("adds what you are owed and what you owe", () => {
    expect(
      netByCurrency([g("PEN", 36500), g("PEN", -18540), g("PEN", 4210), g("PEN", -2475)]),
    ).toEqual([{ currency: "PEN", net: 19695, owed: 40710, owes: 21015 }]);
  });

  it("never adds different currencies together; the most used one goes first", () => {
    expect(netByCurrency([g("USD", 1000), g("PEN", -500), g("USD", 200)])).toEqual([
      { currency: "USD", net: 1200, owed: 1200, owes: 0 },
      { currency: "PEN", net: -500, owed: 0, owes: 500 },
    ]);
    expect(netByCurrency([g("USD", 1000), g("PEN", 500)])[0]!.currency).toBe("PEN");
  });

  it("shows zero soles without groups", () => {
    expect(netByCurrency([])).toEqual([{ currency: "PEN", net: 0, owed: 0, owes: 0 }]);
  });
});

describe("labels", () => {
  it("names the side of the balance", () => {
    expect([netLabel(1), netLabel(-1), netLabel(0)]).toEqual([
      "A tu favor",
      "En contra",
      "Estás a mano",
    ]);
    expect([balanceLabel(1), balanceLabel(-1), balanceLabel(0)]).toEqual([
      "Te deben",
      "Debes",
      "A mano",
    ]);
  });
});
