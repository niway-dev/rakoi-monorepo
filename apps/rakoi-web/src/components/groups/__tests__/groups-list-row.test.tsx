import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsListRow } from "../groups-list-row";

vi.mock("@/hooks/use-pin-group", () => ({
  usePinGroup: () => ({ mutate: vi.fn(), isPending: false }),
}));

const baseGroup = {
  id: "g1",
  name: "salida a playa",
  category: "beach",
  memberCount: 3,
  userBalance: 8220,
  currencyCode: "PEN",
  pinnedAt: null,
};

describe("GroupsListRow", () => {
  it("renders name and member count", () => {
    render(<GroupsListRow group={baseGroup} selected={false} onSelect={() => {}} />);
    expect(screen.getByText("salida a playa")).toBeInTheDocument();
    expect(screen.getByText(/3 members/)).toBeInTheDocument();
  });

  it("clicking the row fires onSelect with the group id", () => {
    const onSelect = vi.fn();
    render(<GroupsListRow group={baseGroup} selected={false} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: /salida a playa/i }));
    expect(onSelect).toHaveBeenCalledWith("g1");
  });

  it("applies selected styling when selected is true", () => {
    render(<GroupsListRow group={baseGroup} selected={true} onSelect={() => {}} />);
    const button = screen.getByRole("button", { name: /salida a playa/i });
    expect(button).toHaveAttribute("data-selected", "true");
  });

  it("falls back to 'other' icon (💰) for unknown category", () => {
    render(
      <GroupsListRow
        group={{ ...baseGroup, category: "definitely-not-real" }}
        selected={false}
        onSelect={() => {}}
      />,
    );
    expect(screen.getByText("💰")).toBeInTheDocument();
  });
});
