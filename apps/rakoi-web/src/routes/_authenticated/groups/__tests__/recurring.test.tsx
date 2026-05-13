import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

// Must be hoisted before any imports that use these modules.
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => {
    const routeObj = (opts: { component: unknown; loader: unknown }) => ({
      ...opts,
      useParams: () => ({ groupId: "g1" }),
    });
    return routeObj;
  },
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  useParams: () => ({ groupId: "g1" }),
}));

vi.mock("@/lib/api-client", () => ({
  api: {
    recurring: {
      getRecurringConfigs: vi.fn(),
      toggleRecurringConfig: vi.fn(),
      generateBillingPeriod: vi.fn(),
      createRecurringConfig: vi.fn(),
    },
  },
  orpc: {},
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), track: vi.fn() }));

vi.mock("@/hooks/use-group-detail", () => ({
  useGroupDetail: vi.fn(),
  groupDetailQueryOptions: (groupId: string) => ({
    queryKey: ["group-detail", groupId],
    queryFn: vi.fn(),
  }),
  groupDetailKeys: { all: ["group-detail"] },
}));

import { api } from "@/lib/api-client";
import { useGroupDetail } from "@/hooks/use-group-detail";
import { RecurringConfigPage } from "../$groupId/recurring";

const mockGroupResponse = {
  data: {
    group: { id: "g1", currencyCode: "PEN" },
    members: [
      { id: "m1", displayName: "Alice", role: "admin" },
      { id: "m2", displayName: "Bob", role: "member" },
    ],
    currentMemberId: "m1",
  },
};

const mockGroupResponseNonAdmin = {
  data: {
    group: { id: "g1", currencyCode: "PEN" },
    members: [
      { id: "m1", displayName: "Alice", role: "admin" },
      { id: "m2", displayName: "Bob", role: "member" },
    ],
    currentMemberId: "m2",
  },
};

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("RecurringConfigPage", () => {
  it("renders page title via i18n key", async () => {
    vi.mocked(useGroupDetail).mockReturnValue({
      data: mockGroupResponse,
      isPending: false,
    } as ReturnType<typeof useGroupDetail>);
    vi.mocked(api.recurring.getRecurringConfigs).mockResolvedValue({
      data: [],
      error: null,
    });

    renderWithQuery(<RecurringConfigPage />);

    await waitFor(() => {
      // "title" not in I18N_KEY_MAP → raw key "title"
      expect(screen.getByRole("heading", { name: /^title$/i })).toBeInTheDocument();
    });
  });

  it("renders empty state for admin with i18n keys", async () => {
    vi.mocked(useGroupDetail).mockReturnValue({
      data: mockGroupResponse,
      isPending: false,
    } as ReturnType<typeof useGroupDetail>);
    vi.mocked(api.recurring.getRecurringConfigs).mockResolvedValue({
      data: [],
      error: null,
    });

    renderWithQuery(<RecurringConfigPage />);

    await waitFor(() => {
      // "emptyTitle" → raw key "emptyTitle"
      expect(screen.getByText("emptyTitle")).toBeInTheDocument();
      // "emptyAdminDesc" → raw key "emptyAdminDesc"
      expect(screen.getByText("emptyAdminDesc")).toBeInTheDocument();
    });
  });

  it("renders empty state for non-admin with i18n keys", async () => {
    vi.mocked(useGroupDetail).mockReturnValue({
      data: mockGroupResponseNonAdmin,
      isPending: false,
    } as ReturnType<typeof useGroupDetail>);
    vi.mocked(api.recurring.getRecurringConfigs).mockResolvedValue({
      data: [],
      error: null,
    });

    renderWithQuery(<RecurringConfigPage />);

    await waitFor(() => {
      // "emptyTitle" → raw key "emptyTitle"
      expect(screen.getByText("emptyTitle")).toBeInTheDocument();
      // "emptyDesc" → raw key "emptyDesc"
      expect(screen.getByText("emptyDesc")).toBeInTheDocument();
    });
  });
});
