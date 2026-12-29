import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  isRedirect,
} from "@tanstack/react-router";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/auth-client", () => ({ authClient: {} }));
vi.mock("@/lib/analytics", () => ({
  track: vi.fn(),
  identify: vi.fn(),
  captureException: vi.fn(),
}));

import { Route as LoginRoute } from "../auth/login";
import { Route as SignupRoute } from "../auth/signup";

type BeforeLoad = (ctx: unknown) => unknown;

async function hrefFor(beforeLoad: unknown, redirectTo: string | undefined) {
  try {
    await (beforeLoad as BeforeLoad)({
      context: { isAuthenticated: true },
      search: { redirect: redirectTo },
    });
  } catch (thrown) {
    if (isRedirect(thrown)) return thrown.options.href;
    throw thrown;
  }
  throw new Error("expected a redirect");
}

describe.each([
  ["login", LoginRoute],
  ["signup", SignupRoute],
])("/auth/%s when already signed in", (_name, route) => {
  it.each([
    ["/groups/1?tab=a#b", "/groups/1?tab=a#b"],
    ["https://evil.example", "/groups"],
    ["//evil.example", "/groups"],
    ["/auth/login", "/groups"],
    [undefined, "/groups"],
  ])("redirects %j to %j", async (redirectTo, expected) => {
    await expect(hrefFor(route.options.beforeLoad, redirectTo)).resolves.toBe(expected);
  });
});

describe("the router, following the login redirect", () => {
  it("keeps the query and the hash of the target", async () => {
    const root = createRootRoute();
    const login = createRoute({
      getParentRoute: () => root,
      path: "/auth/login",
      validateSearch: LoginRoute.options.validateSearch as never,
      beforeLoad: LoginRoute.options.beforeLoad as never,
    });
    const group = createRoute({ getParentRoute: () => root, path: "/groups/$groupId" });
    const router = createRouter({
      routeTree: root.addChildren([login as never, group as never]),
      history: createMemoryHistory({
        initialEntries: [`/auth/login?redirect=${encodeURIComponent("/groups/1?tab=a#b")}`],
      }),
      context: { isAuthenticated: true } as never,
    });

    await router.load();

    expect(router.state.location.pathname).toBe("/groups/1");
    expect(router.state.location.search).toEqual({ tab: "a" });
    expect(router.state.location.hash).toBe("b");
  });
});
