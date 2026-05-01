import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GroupsPreviewMembers } from "../groups-preview-members";

const members = [
  { memberId: "m1", displayName: "Cristian", balance: -33336, isOffline: false },
  { memberId: "m2", displayName: "Allison", balance: 21530, isOffline: false },
  { memberId: "m3", displayName: "Sara", balance: 11806, isOffline: false },
];

describe("GroupsPreviewMembers", () => {
  it("renders 'You' for the current member and names for others", () => {
    render(<GroupsPreviewMembers members={members} currentMemberId="m1" currencyCode="PEN" />);
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.getByText("Allison")).toBeInTheDocument();
    expect(screen.getByText("Sara")).toBeInTheDocument();
  });

  it("renders signed balances per member", () => {
    render(<GroupsPreviewMembers members={members} currentMemberId="m1" currencyCode="PEN" />);
    const negEl = screen.getByText(/333\.36/);
    expect(negEl).toBeInTheDocument();
    const posEl1 = screen.getByText(/215\.30/);
    expect(posEl1).toBeInTheDocument();
  });

  it("renders skeleton state when loading", () => {
    render(<GroupsPreviewMembers members={null} currentMemberId="m1" currencyCode="PEN" loading />);
    expect(screen.getByTestId("members-loading")).toBeInTheDocument();
  });
});
