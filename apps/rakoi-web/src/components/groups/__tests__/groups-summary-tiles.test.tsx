import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsSummaryTiles } from "../groups-summary-tiles";

const summary = {
  youOwe: 38352,
  owedToYou: 58773,
  oweGroups: 3,
  owedGroups: 4,
  settledGroups: 1,
  totalGroups: 8,
};

describe("GroupsSummaryTiles", () => {
  it("renders both tiles with formatted amounts and group counts", () => {
    render(
      <GroupsSummaryTiles
        summary={summary}
        filter="all"
        onFilterChange={() => {}}
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/You owe/i)).toBeInTheDocument();
    expect(screen.getByText(/Owed to you/i)).toBeInTheDocument();
    expect(screen.getByText("3 groups")).toBeInTheDocument();
    expect(screen.getByText("4 groups")).toBeInTheDocument();
  });

  it("clicking 'You owe' tile fires onFilterChange('owe')", () => {
    const onFilterChange = vi.fn();
    render(
      <GroupsSummaryTiles
        summary={summary}
        filter="all"
        onFilterChange={onFilterChange}
        currencyCode="PEN"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /You owe/i }));
    expect(onFilterChange).toHaveBeenCalledWith("owe");
  });

  it("clicking active tile clears the filter", () => {
    const onFilterChange = vi.fn();
    render(
      <GroupsSummaryTiles
        summary={summary}
        filter="owe"
        onFilterChange={onFilterChange}
        currencyCode="PEN"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /You owe/i }));
    expect(onFilterChange).toHaveBeenCalledWith("all");
  });

  it("uses singular 'group' when count is 1", () => {
    render(
      <GroupsSummaryTiles
        summary={{ ...summary, oweGroups: 1, owedGroups: 1 }}
        filter="all"
        onFilterChange={() => {}}
        currencyCode="PEN"
      />,
    );
    expect(screen.getAllByText("1 group")).toHaveLength(2);
  });
});
