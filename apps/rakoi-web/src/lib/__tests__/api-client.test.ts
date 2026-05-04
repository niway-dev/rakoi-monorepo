import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/api-fetch", () => ({
  apiFetch: vi.fn(),
}));
vi.mock("@rakoi/api-contract", () => ({
  contract: {},
}));

describe("api-client", () => {
  it("exports api singleton", async () => {
    const { api } = await import("../api-client");
    expect(api).toBeDefined();
    // createORPCClient returns a Proxy; typeof is "function" or "object" depending on implementation
    expect(api).not.toBeNull();
  });

  it("exports createServerApi factory", async () => {
    const { createServerApi } = await import("../api-client");
    expect(typeof createServerApi).toBe("function");
    const client = createServerApi("http://localhost:3000", "session=abc");
    expect(client).toBeDefined();
  });
});
