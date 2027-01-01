import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import type { ReactNode } from "react";
import type { GroupSummary } from "@rakoi/api-contract";

const PATHS = [
  "/inbox",
  "/groups",
  "/groups/$groupId",
  "/groups/$groupId/expenses/new",
  "/groups/$groupId/expenses/$expenseId/edit",
  "/groups/$groupId/recurring",
  "/wallet",
  "/wallet/bills",
];

/** Renders `ui` in a real router, so links, active states and params behave. */
export async function renderInRouter(
  ui: ReactNode,
  path = "/groups",
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
) {
  // jsdom has no scrolling, which the router restores after each navigation.
  window.scrollTo = vi.fn();
  const root = createRootRoute({
    component: () => (
      <>
        <div data-testid="router-ready" />
        {ui}
        <Outlet />
      </>
    ),
  });
  const router = createRouter({
    routeTree: root.addChildren(
      PATHS.map((p) => createRoute({ getParentRoute: () => root, path: p, component: () => null })),
    ),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  await screen.findByTestId("router-ready");
  return { ...view, router, queryClient };
}

/** A group as the list sends it. Unless said otherwise it holds one currency. */
export function groupSummary(overrides: Partial<GroupSummary> = {}): GroupSummary {
  const currency = overrides.currencyCode ?? "PEN";
  const balance = overrides.userBalance ?? 0;
  return {
    id: "g-1",
    name: "Viaje a Cusco",
    description: null,
    currencyCode: "PEN",
    category: "other",
    memberCount: 4,
    totalExpenses: 152200,
    expenseCount: 5,
    userBalance: 0,
    totalExpensesByCurrency: [{ currency, amountMinor: overrides.totalExpenses ?? 152200 }],
    userBalancesByCurrency: balance === 0 ? [] : [{ currency, amountMinor: balance }],
    pinnedAt: null,
    importantAt: null,
    archivedAt: null,
    memberPreviews: [],
    ...overrides,
  };
}
