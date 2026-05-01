import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsPreviewHeader } from "../groups-preview-header";

const group = {
  id: "g1",
  name: "prueba 2",
  category: "other",
  memberCount: 3,
  expenseCount: 15,
  totalExpenses: 145000,
  currencyCode: "PEN",
};

describe("GroupsPreviewHeader", () => {
  it("renders name + meta + open CTA", () => {
    render(<GroupsPreviewHeader group={group} onOpen={() => {}} />);
    expect(screen.getByText("prueba 2")).toBeInTheDocument();
    expect(screen.getByText(/3 members/)).toBeInTheDocument();
    expect(screen.getByText(/15 expenses/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open group/i })).toBeInTheDocument();
  });

  it("clicking Open group fires onOpen with the group id", () => {
    const onOpen = vi.fn();
    render(<GroupsPreviewHeader group={group} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: /Open group/i }));
    expect(onOpen).toHaveBeenCalledWith("g1");
  });
});
