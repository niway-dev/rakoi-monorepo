import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GroupsPreviewBalanceHero } from "../groups-preview-balance-hero";

describe("GroupsPreviewBalanceHero", () => {
  it("renders YOU OWE label and Settle CTA when balance is negative", () => {
    render(<GroupsPreviewBalanceHero balance={-33336} currencyCode="PEN" />);
    expect(screen.getByText(/You owe/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Settle now/i })).toBeInTheDocument();
  });

  it("renders OWED TO YOU label and Request CTA when balance is positive", () => {
    render(<GroupsPreviewBalanceHero balance={8220} currencyCode="PEN" />);
    expect(screen.getByText(/Owed to you/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Request/i })).toBeInTheDocument();
  });

  it("renders SETTLED label and no CTA when balance is zero", () => {
    render(<GroupsPreviewBalanceHero balance={0} currencyCode="PEN" />);
    expect(screen.getByText(/Settled up/i)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
