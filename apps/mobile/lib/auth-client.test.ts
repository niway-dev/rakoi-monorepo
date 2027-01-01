import { describe, expect, it, vi } from "vitest";

// The client captures `fetch` and the env when it is created, so set both before importing it.
const fetchMock = vi.hoisted(() => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.com";
  const mock = vi.fn(
    async (_url: string | URL | Request, _init?: RequestInit) => new Response("{}"),
  );
  globalThis.fetch = mock as typeof fetch;
  return mock;
});

// Native modules that cannot load in Node; the request itself is what we assert.
vi.mock("expo-secure-store", () => ({}));
vi.mock("@better-auth/expo/client", () => ({ expoClient: () => ({ id: "expo" }) }));

import { authClient } from "./auth-client";

describe("authClient", () => {
  it("sends the app origin, which the API needs to accept a mobile sign-in", async () => {
    await authClient.signIn.email({ email: "ana@example.com", password: "secret-password" });

    const headers = new Headers(fetchMock.mock.calls[0]![1]?.headers);
    expect(headers.get("origin")).toBe("mobile://");
  });
});
