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
    expect(screen.getByRole("button", { name: /compartir resumen/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /recurrentes/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /miembros/i })).toBeInTheDocument();
  });

  it("calls onShareSummary when the tile is clicked", async () => {
    const onShareSummary = vi.fn();
    render(<ActionsTiles groupId="g1" onShareSummary={onShareSummary} onMembers={() => {}} />);
    await userEvent.setup().click(screen.getByRole("button", { name: /compartir resumen/i }));
    expect(onShareSummary).toHaveBeenCalled();
  });

  it("calls onMembers when the Miembros tile is clicked", async () => {
    const onMembers = vi.fn();
    render(<ActionsTiles groupId="g1" onShareSummary={() => {}} onMembers={onMembers} />);
    await userEvent.setup().click(screen.getByRole("button", { name: /miembros/i }));
    expect(onMembers).toHaveBeenCalled();
  });

  it("links Recurrentes tile to a recurring URL", () => {
    render(<ActionsTiles groupId="g1" onShareSummary={() => {}} onMembers={() => {}} />);
    const link = screen.getByRole("link", { name: /recurrentes/i });
    const dest = link.getAttribute("to") ?? link.getAttribute("href") ?? "";
    expect(dest).toMatch(/recurring/);
  });
});
