import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    ...rest
  }: { children: React.ReactNode; to?: string } & Record<string, unknown>) => (
    <a href={to} data-to={to} {...(rest as Record<string, string>)}>
      {children}
    </a>
  ),
}));

import { ActionsTiles } from "../actions-tiles";

describe("<ActionsTiles />", () => {
  it("renders three tiles", () => {
    render(<ActionsTiles groupId="g1" onShareSummary={() => {}} onMembers={() => {}} />);
    expect(
      screen.getByRole("button", { name: /actionsTiles\.shareSummary|share summary/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /actionsTiles\.recurring|recurring/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /actionsTiles\.members|members/i }),
    ).toBeInTheDocument();
  });

  it("calls onShareSummary when the tile is clicked", async () => {
    const onShareSummary = vi.fn();
    render(<ActionsTiles groupId="g1" onShareSummary={onShareSummary} onMembers={() => {}} />);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /actionsTiles\.shareSummary|share summary/i }));
    expect(onShareSummary).toHaveBeenCalled();
  });

  it("calls onMembers when the Members tile is clicked", async () => {
    const onMembers = vi.fn();
    render(<ActionsTiles groupId="g1" onShareSummary={() => {}} onMembers={onMembers} />);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /actionsTiles\.members|members/i }));
    expect(onMembers).toHaveBeenCalled();
  });

  it("links Recurring tile to a recurring URL", () => {
    render(<ActionsTiles groupId="g1" onShareSummary={() => {}} onMembers={() => {}} />);
    const link = screen.getByRole("link", { name: /actionsTiles\.recurring|recurring/i });
    const dest = link.getAttribute("to") ?? link.getAttribute("href") ?? "";
    expect(dest).toMatch(/recurring/);
  });
});

describe("<ActionsTiles /> — navigation", () => {
  it("recurring tile points to the /groups/:groupId/recurring route", () => {
    render(<ActionsTiles groupId="group-abc" onShareSummary={() => {}} onMembers={() => {}} />);
    const link = screen.getByRole("link", { name: /actionsTiles\.recurring|recurring/i });
    expect(link.getAttribute("data-to")).toMatch(/groups.*recurring/);
  });

  it("recurring tile data-to uses the /groups/$groupId/recurring route pattern", () => {
    render(<ActionsTiles groupId="xyz" onShareSummary={() => {}} onMembers={() => {}} />);
    const link = screen.getByRole("link", { name: /actionsTiles\.recurring|recurring/i });
    expect(link.getAttribute("data-to")).toBe("/groups/$groupId/recurring");
  });
});

describe("<ActionsTiles /> — accessibility", () => {
  it("each tile has an accessible name matching its visible label", () => {
    render(<ActionsTiles groupId="g1" onShareSummary={() => {}} onMembers={() => {}} />);

    // mock returns key string for i18n keys
    const shareBtn = screen.getByRole("button", {
      name: /actionsTiles\.shareSummary|share summary/i,
    });
    expect(shareBtn).toBeInTheDocument();

    const membersBtn = screen.getByRole("button", { name: /actionsTiles\.members|members/i });
    expect(membersBtn).toBeInTheDocument();

    const recurringLink = screen.getByRole("link", { name: /actionsTiles\.recurring|recurring/i });
    expect(recurringLink).toBeInTheDocument();
  });
});
