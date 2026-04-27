import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { GroupMember } from "@rakoi/application/groups";
import { ViewingCard } from "../parts/viewing-panel";
import { getMemberColor } from "@/lib/member-color";

const alice: GroupMember = {
  id: "m1",
  userId: "u1",
  displayName: "Alice",
  email: null,
  role: "admin",
  isOffline: false,
  inviteToken: null,
  balance: 0,
};

describe("<ViewingCard />", () => {
  it("renders 'Your breakdown' when the selected member is the current user", () => {
    render(
      <ViewingCard
        selected={alice}
        selectedColor={getMemberColor(alice.id)}
        selectedStats={{ paid: 4000, share: 2750, net: 1250 }}
        isYouSelected
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/your breakdown/i)).toBeInTheDocument();
    expect(screen.getByText(/viewing/i)).toBeInTheDocument();
  });

  it("renders three stat blocks: PAID, OWES, NET — with formatted amounts", () => {
    render(
      <ViewingCard
        selected={alice}
        selectedColor={getMemberColor(alice.id)}
        selectedStats={{ paid: 4000, share: 2750, net: 1250 }}
        isYouSelected
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/^paid$/i)).toBeInTheDocument();
    expect(screen.getByText(/^owes$/i)).toBeInTheDocument();
    expect(screen.getByText(/^net$/i)).toBeInTheDocument();
    expect(screen.getByText("S/40.00")).toBeInTheDocument();
    expect(screen.getByText("S/27.50")).toBeInTheDocument();
    expect(screen.getByText("+S/12.50")).toBeInTheDocument();
  });

  it("uses the unicode minus for a negative net", () => {
    render(
      <ViewingCard
        selected={alice}
        selectedColor={getMemberColor(alice.id)}
        selectedStats={{ paid: 1000, share: 2750, net: -1750 }}
        isYouSelected={false}
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText("−S/17.50")).toBeInTheDocument();
  });

  it('renders "{Name}\'s breakdown" when the viewer is not the selected member', () => {
    const bob: GroupMember = { ...alice, id: "m2", displayName: "Bob" };
    render(
      <ViewingCard
        selected={bob}
        selectedColor={getMemberColor(bob.id)}
        selectedStats={{ paid: 0, share: 0, net: 0 }}
        isYouSelected={false}
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/bob's breakdown/i)).toBeInTheDocument();
  });
});
