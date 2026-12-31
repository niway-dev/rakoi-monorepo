import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AmountCard } from "../amount-card";

describe("AmountCard", () => {
  it("shows the label, the currency, the amount and both footer figures", () => {
    render(
      <AmountCard
        label="You're owed"
        currency="S/"
        amount="365.00"
        footerStart="Group total · S/ 1,522.00"
        footerEnd="5 expenses"
      />,
    );

    const card = screen.getByRole("group", { name: "You're owed" });
    expect(card).toHaveTextContent("S/");
    expect(card).toHaveTextContent("365.00");
    expect(card).toHaveTextContent("Group total · S/ 1,522.00");
    expect(card).toHaveTextContent("5 expenses");
  });

  it("hides the wave from assistive technology", () => {
    const { container } = render(<AmountCard label="Net" currency="S/" amount="1.00" />);

    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
