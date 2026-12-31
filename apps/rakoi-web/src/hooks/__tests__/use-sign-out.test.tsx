import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: vi.fn() }),
}));
vi.mock("@/lib/auth/auth-client", () => ({ authClient: { signOut: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), reset: vi.fn() }));

import { groupKeys } from "@/hooks/use-groups";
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
});
