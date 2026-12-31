import { describe, expect, it, vi } from "vitest";

// A session as the app stores it on the device.
const stored = vi.hoisted(() => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.com";
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  return new Map([
    [
      "mobile_cookie",
      JSON.stringify({ "better-auth.session_token": { value: "stored-token", expires } }),
    ],
  ]);
});

vi.mock("expo-secure-store", () => ({
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  getItemAsync: async (key: string) => stored.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void stored.set(key, value),
}));

// The real Better Auth Expo client runs; only the native modules under it are replaced.
vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  AppState: { addEventListener: () => ({ remove: () => {} }) },
}));
vi.mock("expo-constants", () => ({ default: { expoConfig: { scheme: "mobile" } } }));
vi.mock("expo-linking", () => ({ createURL: () => "mobile://" }));
vi.mock("expo-web-browser", () => ({}));
vi.mock("expo-network", () => ({ addNetworkStateListener: () => ({ remove: () => {} }) }));

import { apiFetch } from "./api-client";

describe("apiFetch", () => {
  it("sends the stored session cookie", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ data: [] })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiFetch("/api/v1/groups");

    const headers = new Headers(fetchMock.mock.calls[0]![1]?.headers);
    expect(headers.get("cookie")).toContain("better-auth.session_token=stored-token");
  });

  it("sends PATCH bodies, which the wallet routes need", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ data: {} })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiFetch("/api/v1/wallet/entries/e1/confirm", { method: "PATCH", body: { note: "ok" } });

    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: "PATCH", body: '{"note":"ok"}' });
  });

  it("sends an empty object when a write has no body, as the API requires", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ data: null })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiFetch("/api/v1/notifications/read-all", { method: "POST" });
    await apiFetch("/api/v1/groups");

    const [write, read] = fetchMock.mock.calls.map((call) => call[1]!);
    expect(write!.body).toBe("{}");
    expect(new Headers(write!.headers).get("content-type")).toBe("application/json");
    expect(read!.body).toBeUndefined();
  });

  it("fails with the message of the API, whose routes send it at the top level", async () => {
    const answer = (body: unknown, status: number) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(JSON.stringify(body), { status })),
      );

    answer({ defined: false, code: "NOT_FOUND", status: 404, message: "Invite not found" }, 404);
    await expect(apiFetch("/api/v1/groups/join")).rejects.toThrow("Invite not found");

    answer({ data: null, error: { message: "Forbidden" } }, 403);
    await expect(apiFetch("/api/v1/groups")).rejects.toThrow("Forbidden");
  });

  it("fails with the status when the answer explains nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>Bad gateway</html>", { status: 502 })),
    );
    await expect(apiFetch("/api/v1/groups")).rejects.toThrow("HTTP 502");
  });

  it("carries the HTTP status on errors, so a screen can treat 429 differently", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ message: "Reminder already sent in the last 24 hours" }), {
            status: 429,
          }),
      ),
    );
    await expect(apiFetch("/api/v1/payments/remind", { method: "POST" })).rejects.toMatchObject({
      message: "Reminder already sent in the last 24 hours",
      status: 429,
    });
  });
});
