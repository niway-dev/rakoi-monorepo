import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  Object.assign(process.env, {
    DATABASE_URL: "postgresql://user:password@localhost/rakoi_rate_limit_test",
    BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
    BETTER_AUTH_URL: "http://localhost:3000",
    CORS_ORIGIN: "http://localhost:5173",
    RESEND_API_KEY: "test-key",
    RESEND_FROM_EMAIL: "test@example.com",
    APP_URL: "http://localhost:5173",
  });
});

const { auth } = await import("@/lib/auth");

// The real options, with an in-memory store and the limiter on (it is only on
// by default in production).
const limited = betterAuth({
  ...auth.options,
  database: memoryAdapter({ user: [], account: [], session: [], verification: [] }),
  rateLimit: { enabled: true },
});

const signInFrom = async (clientIp: string) => {
  const response = await limited.handler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:5173",
        "cf-connecting-ip": clientIp,
      },
      body: JSON.stringify({ email: "nobody@example.com", password: "not-a-real-password" }),
    }),
  );
  return response.status;
};

describe("auth rate limit", () => {
  it("counts each client by the address Cloudflare reports", async () => {
    const first = [];
    for (let attempt = 0; attempt < 4; attempt++) first.push(await signInFrom("203.0.113.7"));

    expect(first).toEqual([401, 401, 401, 429]);
    expect(await signInFrom("198.51.100.4")).toBe(401);
  });
});
