import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

let isLoading = true;
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (state: { isLoading: boolean }) => unknown }) =>
    select({ isLoading }),
}));

import Loader from "../loader";
import { NotFound } from "../not-found";
import { PendingIndicator } from "../pending-indicator";

describe("router states", () => {
  it("announces the pending route", () => {
    render(<Loader />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });

  it("says when a page does not exist", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "Not Found" })).toBeInTheDocument();
  });

  it("shows a progress bar only while the router loads", () => {
    isLoading = true;
    const { unmount } = render(<PendingIndicator />);
    expect(screen.getByRole("progressbar", { name: "Loading" })).toBeInTheDocument();
    unmount();

    isLoading = false;
    render(<PendingIndicator />);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
