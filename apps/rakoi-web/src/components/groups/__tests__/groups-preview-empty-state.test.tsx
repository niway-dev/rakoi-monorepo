import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GroupsPreviewEmptyState } from "../groups-preview-empty-state";

describe("GroupsPreviewEmptyState", () => {
  it("renders a prompt for the user", () => {
    render(<GroupsPreviewEmptyState />);
    expect(screen.getByText(/Select a group/i)).toBeInTheDocument();
  });
});
