import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CurrencyBalancesPanel, type CurrencyDebt } from "../currency-balances-panel";

const penDebt: CurrencyDebt = {
  fromMemberId: "b",
  fromName: "Beto",
  toMemberId: "a",
  toName: "Ana",
  currency: "PEN",
  amountMinor: 4500, // S/45.00
};

const jpyDebt: CurrencyDebt = {
  fromMemberId: "b",
  fromName: "Beto",
  toMemberId: "a",
  toName: "Ana",
  currency: "JPY",
  amountMinor: 3200, // ¥3,200 — exp 0, no decimals
};

describe("CurrencyBalancesPanel", () => {
  it("renders nothing when the group has a single currency", () => {
    render(<CurrencyBalancesPanel simplifiedDebtsByCurrency={[penDebt]} />);
    expect(screen.queryByTestId("currency-balances-panel")).toBeNull();
  });

  it("renders nothing when data is absent", () => {
    render(<CurrencyBalancesPanel simplifiedDebtsByCurrency={undefined} />);
    expect(screen.queryByTestId("currency-balances-panel")).toBeNull();
  });

  it("shows a section per currency when the group mixes currencies", () => {
    render(<CurrencyBalancesPanel simplifiedDebtsByCurrency={[penDebt, jpyDebt]} />);
    expect(screen.getByTestId("currency-balances-panel")).toBeInTheDocument();
    // both currency headings present
    expect(screen.getByText("PEN")).toBeInTheDocument();
    expect(screen.getByText("JPY")).toBeInTheDocument();
    // debtor/creditor names rendered
    expect(screen.getAllByText("Beto").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ana").length).toBeGreaterThan(0);
  });

  it("formats amounts exponent-aware: JPY has no decimals, PEN has two", () => {
    render(<CurrencyBalancesPanel simplifiedDebtsByCurrency={[penDebt, jpyDebt]} />);
    // ¥3,200 must NOT be rendered as 32.00 (the legacy /100 bug)
    expect(screen.getByText(/3,200/)).toBeInTheDocument();
    expect(screen.queryByText(/32\.00/)).toBeNull();
    // S/45.00 keeps two decimals
    expect(screen.getByText(/45\.00/)).toBeInTheDocument();
  });
});
