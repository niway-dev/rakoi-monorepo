import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GroupsPreviewEmptyState } from "../groups-preview-empty-state";

describe("GroupsPreviewEmptyState", () => {
  it("renders the title via i18n key (previewEmpty.title)", () => {
    render(<GroupsPreviewEmptyState />);
    expect(screen.getByText("Select a group to see balance")).toBeInTheDocument();
  });

  it("renders the description via i18n key (previewEmpty.desc)", () => {
    render(<GroupsPreviewEmptyState />);
    expect(
      screen.getByText(
        "Pick any group from the list on the left to preview its balance, members, and recent activity.",
      ),
    ).toBeInTheDocument();
  });
});
