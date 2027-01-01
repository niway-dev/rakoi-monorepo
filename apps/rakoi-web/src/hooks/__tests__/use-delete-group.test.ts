import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const deleteGroupMock = vi.fn();
vi.mock("@/lib/api-client", () => ({
  api: {
    groups: {
      deleteGroup: (...a: unknown[]) => deleteGroupMock(...a),
    },
  },
  createServerApi: () => ({
    groups: {
      deleteGroup: (...a: unknown[]) => deleteGroupMock(...a),
    },
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));
vi.mock("@rakoi/web-ui/v2", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/analytics", () => ({
  track: vi.fn(),
  captureException: vi.fn(),
}));
vi.mock("@/hooks/use-groups", () => ({
  groupKeys: { all: ["groups"] },
}));

import { useDeleteGroup } from "../use-delete-group";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

beforeEach(() => vi.clearAllMocks());

describe("useDeleteGroup", () => {
  it("throws when server function returns an error response", async () => {
    deleteGroupMock.mockResolvedValue({
      data: null,
      error: { message: "Something went wrong", code: "INTERNAL" },
    });
    const { result } = renderHook(() => useDeleteGroup(), { wrapper });
    await expect(act(() => result.current.mutateAsync("g1"))).rejects.toThrow(
      "Something went wrong",
    );
  });

  it("resolves when server function returns success", async () => {
    deleteGroupMock.mockResolvedValue({ data: { success: true }, error: null });
    const { result } = renderHook(() => useDeleteGroup(), { wrapper });
    await expect(act(() => result.current.mutateAsync("g1"))).resolves.not.toThrow();
  });
});
