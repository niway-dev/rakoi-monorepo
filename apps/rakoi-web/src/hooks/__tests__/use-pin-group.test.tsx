import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({
  api: { groups: { toggleGroupPin: vi.fn().mockRejectedValue(new Error("down")) } },
  orpc: {},
}));
vi.mock("@/hooks/use-groups", () => ({
  groupKeys: { list: () => ["groups", "list"] },
  groupsQueryOptions: () => ({ queryKey: ["groups", "list"] }),
}));
vi.mock("@/hooks/use-group-detail", () => ({
  groupDetailQueryOptions: (id: string) => ({ queryKey: ["groups", id] }),
}));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn() }));
vi.mock("@rakoi/web-ui/v2", () => ({ toast: { error: vi.fn() } }));

import { toast } from "@rakoi/web-ui/v2";
import { usePinGroup } from "../use-pin-group";

describe("usePinGroup", () => {
  it("says so when a group cannot be pinned", async () => {
    const client = new QueryClient();
    const { result } = renderHook(() => usePinGroup(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    await act(() => result.current.mutateAsync("g-1").catch(() => {}));

    expect(toast.error).toHaveBeenCalledOnce();
  });
});
