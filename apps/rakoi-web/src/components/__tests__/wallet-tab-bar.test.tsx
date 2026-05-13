import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    activeProps: _activeProps,
    activeOptions: _activeOptions,
    inactiveProps: _inactiveProps,
    className,
    ...rest
  }: {
    to: string;
    children: React.ReactNode;
    activeProps?: Record<string, unknown>;
    activeOptions?: Record<string, unknown>;
    inactiveProps?: Record<string, unknown>;
    className?: string;
  }) => (
    <a href={to} className={className} {...rest}>
      {children}
    </a>
  ),
  useRouterState: () => ({ location: { pathname: "/wallet" } }),
}));

import { WalletTabBar } from "../wallet-tab-bar";

describe("WalletTabBar", () => {
  it("renders Dashboard and Bills links", () => {
    render(<WalletTabBar />);
    expect(screen.getByRole("link", { name: /dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /bills/i })).toBeInTheDocument();
  });

  it("Dashboard link points to /wallet", () => {
    render(<WalletTabBar />);
    expect(screen.getByRole("link", { name: /dashboard/i })).toHaveAttribute("href", "/wallet");
  });

  it("Bills link points to /wallet/bills", () => {
    render(<WalletTabBar />);
    expect(screen.getByRole("link", { name: /bills/i })).toHaveAttribute("href", "/wallet/bills");
  });
});
