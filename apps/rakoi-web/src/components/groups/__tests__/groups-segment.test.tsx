import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GroupsSegment } from "../groups-segment";

describe("GroupsSegment", () => {
  it("renders title, count, and children", () => {
    render(
      <GroupsSegment title="Action needed" count={3} accent="negative">
        <div>row 1</div>
        <div>row 2</div>
      </GroupsSegment>,
    );
    expect(screen.getByText("Action needed")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("row 1")).toBeInTheDocument();
    expect(screen.getByText("row 2")).toBeInTheDocument();
  });
});
