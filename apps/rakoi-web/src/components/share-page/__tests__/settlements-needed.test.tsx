import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { SettlementsNeeded } from "../settlements-needed";

const settlements = [
  { from_member_id: "m1", from_name: "Angelo", to_member_id: "m2", to_name: "jp", amount: 9406 },
  { from_member_id: "m3", from_name: "Fabrizio", to_member_id: "m2", to_name: "jp", amount: 9405 },
];

describe("<SettlementsNeeded />", () => {
  it("renders each settlement's from and to names", () => {
    render(<SettlementsNeeded settlements={settlements} currency="PEN" />);
    expect(screen.getByText("Angelo")).toBeInTheDocument();
    expect(screen.getAllByText("jp")).toHaveLength(2);
    expect(screen.getByText("Fabrizio")).toBeInTheDocument();
  });

  it("renders all settlements inside a single card (one table-like container)", () => {
    const { container } = render(<SettlementsNeeded settlements={settlements} currency="PEN" />);
    // All rows inside one wrapping card — not individual cards per settlement
    const cards = container.querySelectorAll("[data-slot='card']");
    expect(cards).toHaveLength(1);
  });

  it("formats each debt in its own currency", () => {
    render(
      <SettlementsNeeded
        currency="PEN"
        settlements={[
          { ...settlements[0]!, amount: 1000 },
          { ...settlements[1]!, amount: 500, currency: "JPY" },
        ]}
      />,
    );
    expect(screen.getByText("S/10.00")).toBeInTheDocument();
    expect(screen.getByText("¥500")).toBeInTheDocument();
  });

  it("shows 'All settled!' when settlements list is empty", () => {
    render(<SettlementsNeeded settlements={[]} currency="PEN" />);
    expect(screen.getByText(/all settled/i)).toBeInTheDocument();
  });

  it("renders the section heading", () => {
    render(<SettlementsNeeded settlements={settlements} currency="PEN" />);
    expect(screen.getByRole("heading", { name: /settlements needed/i })).toBeInTheDocument();
  });
});
