import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  createFileRoute: () => (options: object) => ({
    ...options,
    useParams: () => ({ groupId: "g-1" }),
  }),
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/lib/api-client", () => ({
  api: {
    groups: { getGroupDetail: vi.fn() },
    recurring: { getRecurringConfigs: vi.fn(), generateBillingPeriod: vi.fn() },
  },
  orpc: {},
}));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), track: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { api } from "@/lib/api-client";
import { Route } from "../_authenticated/groups/$groupId/recurring";

const Page = (Route as unknown as { component: ComponentType }).component;
const ok = (data: unknown) => ({ data, error: null }) as never;

describe("RecurringConfigPage", () => {
  it("refreshes the balances after generating a period", async () => {
    vi.mocked(api.groups.getGroupDetail).mockResolvedValue(
      ok({
        group: { id: "g-1", currencyCode: "PEN" },
        members: [{ id: "me", displayName: "Andrea Paredes", role: "admin" }],
        currentMemberId: "me",
      }),
    );
    vi.mocked(api.recurring.getRecurringConfigs).mockResolvedValue(
      ok([
        {
          id: "r1",
          name: "Internet",
          amount: 8990,
          frequency: "monthly",
          payerId: "me",
          memberIds: null,
          isActive: true,
        },
      ]),
    );
    vi.mocked(api.recurring.generateBillingPeriod).mockResolvedValue(ok({}));
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    render(
      <QueryClientProvider client={queryClient}>
        <Page />
      </QueryClientProvider>,
    );
    await userEvent.click(await screen.findByRole("button", { name: /generate ?now/i }));

    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["group-balances"] }));
  });
});
