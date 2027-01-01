import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: vi.fn() }),
}));
vi.mock("@/lib/auth/auth-client", () => ({ authClient: { signOut: vi.fn() } }));
vi.mock("@/lib/api-client", () => ({
  api: {},
  orpc: { inbox: { getPendingCount: { key: () => ["pending-count"] } } },
}));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), reset: vi.fn() }));
vi.mock("@rakoi/web-ui", () => ({ toast: { error: vi.fn() } }));

import { toast } from "@rakoi/web-ui";
import { groupKeys } from "@/hooks/use-groups";
import { authClient } from "@/lib/auth/auth-client";
import { useSignOut } from "../use-session";

describe("useSignOut", () => {
  // The next person to sign in on this tab must not be shown these.
  it("forgets the group list", async () => {
    const client = new QueryClient();
    client.setQueryData(groupKeys.list(), { data: [], error: null });
    const { result } = renderHook(() => useSignOut(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    await act(() => result.current.mutateAsync());

    expect(client.getQueryData(groupKeys.list())).toBeUndefined();
  });

  it("forgets what was waiting on them", async () => {
    const client = new QueryClient();
    const key = ["pending-count", { today: "2026-12-15" }];
    client.setQueryData(key, { data: { count: 2 }, error: null });
    const { result } = renderHook(() => useSignOut(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    await act(() => result.current.mutateAsync());

    expect(client.getQueryData(key)).toBeUndefined();
  });

  it("says so when signing out fails", async () => {
    vi.mocked(authClient.signOut).mockRejectedValueOnce(new Error("down"));
    const client = new QueryClient();
    const { result } = renderHook(() => useSignOut(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    await act(() => result.current.mutateAsync().catch(() => {}));

    expect(toast.error).toHaveBeenCalledWith("Failed to sign out. Please try again.");
  });
});
