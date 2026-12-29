import { describe, expect, it, vi } from "vitest";

// The config is imported for real; no query is sent, the check only reads the
// Drizzle schema objects handed to the adapter.
vi.hoisted(() => {
  Object.assign(process.env, {
    DATABASE_URL: "postgresql://user:password@localhost/rakoi_schema_test",
    BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
    BETTER_AUTH_URL: "http://localhost:3000",
    CORS_ORIGIN: "http://localhost:5173",
    RESEND_API_KEY: "test-key",
    RESEND_FROM_EMAIL: "test@example.com",
    APP_URL: "http://localhost:5173",
  });
});

const { auth } = await import("@/lib/auth");

describe("auth database schema", () => {
  it("passes Better Auth's schema check, which gates every auth request", async () => {
    const context = await auth.$context;

    expect(context.checkSchema).toBeTypeOf("function");
    await expect(Promise.resolve(context.checkSchema?.())).resolves.toBeUndefined();
  });
});
