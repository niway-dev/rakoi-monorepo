// @vitest-environment node
import { attachRouterServerSsrUtils } from "@tanstack/react-router/ssr/server";
import { describe, expect, it, vi } from "vitest";

import { getRouter } from "../../router";

// The real route tree pulls in every page; this is about the router/query wiring.
vi.mock("../../routeTree.gen", async () => {
  const { createRootRoute } = await import("@tanstack/react-router");
  return { routeTree: createRootRoute() };
});

// The router/query integration only runs its server branch during SSR, so this
// attaches the same per-request SSR state TanStack Start does.
function createServerRouter() {
  const router = getRouter();
  attachRouterServerSsrUtils({ router, manifest: undefined });
  return router;
}

describe("router SSR query integration", () => {
  it("runs a query while rendering on the server and sends it to the client", async () => {
    const router = createServerRouter();
    const { queryClient } = router.options.context;

    await expect(
      queryClient.fetchQuery({ queryKey: ["ssr-check"], queryFn: async () => "loaded" }),
    ).resolves.toBe("loaded");

    // The payload the client hydrates from; its shape is internal to TanStack.
    const payload = JSON.stringify(await router.options.dehydrate?.());

    expect(payload).toContain("ssr-check");
    expect(payload).toContain("loaded");
  });
});
