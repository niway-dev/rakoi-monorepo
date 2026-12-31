import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const state = vi.hoisted(() => ({
  location: { pathname: "/" },
  resolvedLocation: undefined as { pathname: string } | undefined,
}));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (s: typeof state) => unknown }) => select(state),
  Link: ({ children }: { children?: React.ReactNode }) => <a href="#">{children}</a>,
}));
vi.mock("../public/public-header", () => ({ PublicHeader: () => <p>public header</p> }));
vi.mock("../user-menu", () => ({ default: () => null }));
vi.mock("../notification-bell", () => ({ NotificationBell: () => null }));
vi.mock("../locale-switcher", () => ({ LocaleSwitcherCompact: () => null }));

import Header from "../header";

const renderAt = (pathname: string, resolved?: string) => {
  state.location = { pathname };
  state.resolvedLocation = resolved === undefined ? undefined : { pathname: resolved };
  return render(<Header isAuthenticated userName="Ana" userEmail="ana@x.com" theme="dark" />);
};

describe("<Header />", () => {
  it.each(["/", "/auth/login", "/auth/signup", "/join/ABC123", "/s/abc"])(
    "uses the public header on %s",
    (pathname) => {
      renderAt(pathname);
      expect(screen.getByText("public header")).toBeInTheDocument();
    },
  );

  it.each(["/groups", "/groups/1", "/wallet", "/friends", "/notifications", "/settings"])(
    "keeps the app header on %s",
    (pathname) => {
      renderAt(pathname);
      expect(screen.queryByText("public header")).not.toBeInTheDocument();
      expect(screen.getByRole("navigation")).toBeInTheDocument();
    },
  );

  it("follows the screen on display while the next one is still loading", () => {
    renderAt("/groups", "/auth/login");
    expect(screen.getByText("public header")).toBeInTheDocument();
  });
});
