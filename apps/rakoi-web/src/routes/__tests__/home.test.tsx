import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";

// vi.mock is hoisted — cannot reference outer-scope let/const vars.
// We use vi.hoisted() to create the spy so it is available at hoist time.
const { mockUseRouteContext } = vi.hoisted(() => ({
  mockUseRouteContext: vi.fn().mockReturnValue({ isAuthenticated: false }),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => {
    // The returned object is assigned to `Route` in index.tsx.
    // It needs a `useRouteContext` method.
    const routeObj = { loader: undefined, component: undefined } as {
      loader: undefined;
      component: undefined;
      useRouteContext: typeof mockUseRouteContext;
    };
    routeObj.useRouteContext = mockUseRouteContext;
    return routeObj;
  },
  Link: ({
    children,
    to,
    ...rest
  }: { children: React.ReactNode; to: string } & Record<string, unknown>) => (
    <a href={to} {...(rest as Record<string, string>)}>
      {children}
    </a>
  ),
}));

// Import after mocks
import { HomePage } from "../index";

function renderHomePage() {
  return render(<HomePage />);
}

beforeEach(() => {
  mockUseRouteContext.mockReturnValue({ isAuthenticated: false });
});

describe("HomePage", () => {
  it("renders hero title via i18n key", () => {
    renderHomePage();
    // mock returns key as value: t("hero.title") → "hero.title"
    expect(screen.getByText("hero.title")).toBeInTheDocument();
  });

  it("renders hero subtitle via i18n key", () => {
    renderHomePage();
    expect(screen.getByText("hero.subtitle")).toBeInTheDocument();
  });

  it("renders hero description via i18n key", () => {
    renderHomePage();
    expect(screen.getByText("hero.desc")).toBeInTheDocument();
  });

  it("renders Get Started and Sign In buttons for anonymous users", () => {
    renderHomePage();
    // hero.ctaStart → raw key "hero.ctaStart"
    expect(screen.getAllByText("hero.ctaStart").length).toBeGreaterThan(0);
    // hero.ctaSignIn → raw key "hero.ctaSignIn"
    expect(screen.getAllByText("hero.ctaSignIn").length).toBeGreaterThan(0);
  });

  it("renders Go to Dashboard button for authenticated users", () => {
    mockUseRouteContext.mockReturnValue({ isAuthenticated: true });
    renderHomePage();
    // hero.ctaDashboard → raw key "hero.ctaDashboard"
    expect(screen.getAllByText("hero.ctaDashboard").length).toBeGreaterThan(0);
  });

  it("renders brand story section heading via i18n key", () => {
    renderHomePage();
    expect(screen.getByText("name.heading")).toBeInTheDocument();
  });

  it("renders brand story subheading via i18n key", () => {
    renderHomePage();
    expect(screen.getByText("name.subheading")).toBeInTheDocument();
  });

  it("renders brand story from text via i18n key", () => {
    renderHomePage();
    expect(screen.getByText("name.from")).toBeInTheDocument();
  });

  it("renders RA, KO, I syllable labels via i18n keys", () => {
    renderHomePage();
    expect(screen.getByText("name.ra")).toBeInTheDocument();
    expect(screen.getByText("name.ko")).toBeInTheDocument();
    expect(screen.getByText("name.i")).toBeInTheDocument();
  });

  it("renders quechua word labels via i18n keys", () => {
    renderHomePage();
    expect(screen.getByText("name.rakiy")).toBeInTheDocument();
    expect(screen.getByText("name.qori")).toBeInTheDocument();
    expect(screen.getByText("name.ayni")).toBeInTheDocument();
  });

  it("renders quechua meaning labels via i18n keys", () => {
    renderHomePage();
    expect(screen.getByText("name.toSplit")).toBeInTheDocument();
    expect(screen.getByText("name.money")).toBeInTheDocument();
    expect(screen.getByText("name.reciprocity")).toBeInTheDocument();
  });

  it("renders features heading via i18n key", () => {
    renderHomePage();
    expect(screen.getByText("features.heading")).toBeInTheDocument();
  });

  it("renders all feature titles via i18n keys", () => {
    renderHomePage();
    expect(screen.getByText("features.groups")).toBeInTheDocument();
    expect(screen.getByText("features.tracking")).toBeInTheDocument();
    expect(screen.getByText("features.debts")).toBeInTheDocument();
    expect(screen.getByText("features.settlements")).toBeInTheDocument();
    expect(screen.getByText("features.currency")).toBeInTheDocument();
    expect(screen.getByText("features.invites")).toBeInTheDocument();
  });

  it("renders all feature descriptions via i18n keys", () => {
    renderHomePage();
    expect(screen.getByText("features.groupsDesc")).toBeInTheDocument();
    expect(screen.getByText("features.trackingDesc")).toBeInTheDocument();
    expect(screen.getByText("features.debtsDesc")).toBeInTheDocument();
    expect(screen.getByText("features.settlementsDesc")).toBeInTheDocument();
    expect(screen.getByText("features.currencyDesc")).toBeInTheDocument();
    expect(screen.getByText("features.invitesDesc")).toBeInTheDocument();
  });

  it("renders anonymous CTA heading and subheading via i18n keys", () => {
    renderHomePage();
    expect(screen.getByText("cta.anonymousHeading")).toBeInTheDocument();
    expect(screen.getByText("cta.anonymousSubheading")).toBeInTheDocument();
    expect(screen.getAllByText("cta.anonymousButton").length).toBeGreaterThan(0);
  });

  it("renders authenticated CTA heading and subheading via i18n keys", () => {
    mockUseRouteContext.mockReturnValue({ isAuthenticated: true });
    renderHomePage();
    expect(screen.getByText("cta.authenticatedHeading")).toBeInTheDocument();
    expect(screen.getByText("cta.authenticatedSubheading")).toBeInTheDocument();
    expect(screen.getAllByText("cta.authenticatedButton").length).toBeGreaterThan(0);
  });

  it("renders footer text via i18n key", () => {
    renderHomePage();
    expect(screen.getByText("footer")).toBeInTheDocument();
  });
});

describe("HomePage as a v2 screen", () => {
  const hrefs = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));

  it("is a v2 screen with one h1 and a heading per feature", () => {
    const { container } = renderHomePage();
    expect(container.querySelector('[data-ui="v2"]')).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("hero.title");
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(6);
  });

  it("offers sign up and sign in as links to a signed-out visitor", () => {
    renderHomePage();
    expect(screen.getByRole("link", { name: "hero.ctaStart" })).toHaveAttribute(
      "href",
      "/auth/signup",
    );
    expect(screen.getByRole("link", { name: "hero.ctaSignIn" })).toHaveAttribute(
      "href",
      "/auth/login",
    );
    expect(hrefs()).toEqual(["/auth/signup", "/auth/login", "/auth/signup"]);
    // A button inside a link is two controls for one action.
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("sends a signed-in visitor to the groups", () => {
    mockUseRouteContext.mockReturnValue({ isAuthenticated: true });
    renderHomePage();
    expect(hrefs()).toEqual(["/groups", "/groups"]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
