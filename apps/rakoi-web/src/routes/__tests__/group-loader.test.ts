import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({ api: {}, orpc: {} }));

import { Route } from "../_authenticated/groups/$groupId/index";

type Loader = (args: {
  context: { queryClient: Record<string, unknown> };
  params: { groupId: string };
}) => Promise<unknown>;

/** Runs the loader with a recurring list that never answers. */
async function loadWithStuckRecurring() {
  const prefetchQuery = vi.fn(() => new Promise(() => {}));
  const loaded = (Route.options.loader as unknown as Loader)({
    context: { queryClient: { ensureQueryData: async () => ({}), prefetchQuery } },
    params: { groupId: "g-1" },
  });
  const outcome = await Promise.race([
    loaded.then(() => "shown"),
    new Promise((resolve) => setTimeout(() => resolve("held"), 100)),
  ]);
  // It is asked for early, so the section rarely waits.
  expect(prefetchQuery).toHaveBeenCalledOnce();
  return outcome;
}

afterEach(() => vi.unstubAllGlobals());

describe("group screen loader", () => {
  it("does not hold a navigation in the browser for the recurring list", async () => {
    await expect(loadWithStuckRecurring()).resolves.toBe("shown");
  });

  // Unawaited, the server would render the section's skeleton while the data
  // could reach the browser before it hydrates.
  it("waits for it on the server, so that hydration matches", async () => {
    vi.stubGlobal("window", undefined);

    await expect(loadWithStuckRecurring()).resolves.toBe("held");
  });
});
