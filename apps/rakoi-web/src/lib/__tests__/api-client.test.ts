import { describe, it, expect, vi, afterEach } from "vitest";
import { api, orpc } from "../api-client";

function mockFetchOnce(body: unknown, status = 200) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

describe("api-client", () => {
  let fetchSpy: ReturnType<typeof mockFetchOnce>;

  afterEach(() => {
    fetchSpy?.mockRestore();
  });

  it("issues a GET request to /api/v1/groups for listGroups", async () => {
    fetchSpy = mockFetchOnce({ data: [], error: null });
    const result = await api.groups.listGroups({});

    const [reqArg, init] = fetchSpy.mock.calls[0]!;
    const req = reqArg instanceof Request ? reqArg : new Request(String(reqArg), init);

    expect(req.method).toBe("GET");
    expect(req.url).toMatch(/\/api\/v1\/groups(\?.*)?$/);
    expect(result).toEqual({ data: [], error: null });
  });

  it("substitutes path params in /api/v1/groups/{groupId}", async () => {
    fetchSpy = mockFetchOnce({ data: null, error: { message: "not found" } }, 404);

    await api.groups.getGroupDetail({ groupId: "g-123" }).catch(() => undefined);

    const [reqArg, init] = fetchSpy.mock.calls[0]!;
    const req = reqArg instanceof Request ? reqArg : new Request(String(reqArg), init);

    expect(req.method).toBe("GET");
    expect(req.url).toMatch(/\/api\/v1\/groups\/g-123(\?.*)?$/);
  });

  it("forwards credentials to fetch", async () => {
    fetchSpy = mockFetchOnce({ data: [], error: null });
    await api.groups.listGroups({});

    const [, init] = fetchSpy.mock.calls[0]!;
    expect(init?.credentials).toBe("include");
  });

  it("exposes orpc tanstack-query utilities", () => {
    expect(orpc).toBeDefined();
    expect(orpc.groups.listGroups.queryOptions).toBeTypeOf("function");
    expect(orpc.groups.createGroup.mutationOptions).toBeTypeOf("function");
  });
});
