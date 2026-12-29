import { describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { expo } from "@better-auth/expo";
import { disabledAuthPaths } from "@/lib/auth-options";

const auth = betterAuth({
  baseURL: "http://localhost:3000/api/auth",
  secret: "test-secret-test-secret-test-secret",
  database: memoryAdapter({}),
  emailAndPassword: { enabled: true },
  plugins: [expo()],
  disabledPaths: disabledAuthPaths,
});

describe("disabled Expo authorization proxy", () => {
  it("returns 404 without a trailing slash", async () => {
    const res = await auth.handler(
      new Request("http://localhost:3000/api/auth/expo-authorization-proxy"),
    );

    expect(res.status).toBe(404);
  });

  it("returns 404 with a trailing slash", async () => {
    const res = await auth.handler(
      new Request("http://localhost:3000/api/auth/expo-authorization-proxy/"),
    );

    expect(res.status).toBe(404);
  });

  it("keeps an unrelated auth route answering", async () => {
    const res = await auth.handler(new Request("http://localhost:3000/api/auth/ok"));

    expect(res.status).toBe(200);
  });
});
