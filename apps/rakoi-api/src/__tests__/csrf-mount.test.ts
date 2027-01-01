import { describe, expect, it, vi } from "vitest";
import app from "../index";

vi.mock("../env", () => ({ env: { CORS_ORIGIN: ["https://rakoi.app"] } }));
vi.mock("../lib/auth", () => ({ auth: { handler: () => new Response("auth") } }));
vi.mock("../router", () => ({ appRouter: {} }));
vi.mock("../cron/billing-cron", () => ({ handleScheduled: vi.fn() }));
vi.mock("../cron/recurring-cron", () => ({ handleRecurringSchedule: vi.fn() }));

const post = (path: string, origin: string) =>
  app.fetch(new Request(`https://rakoi.app${path}`, { method: "POST", headers: { origin } }));

describe("Origin check mounting", () => {
  it("guards /api/v1/*", async () => {
    expect((await post("/api/v1/groups", "https://other.example")).status).toBe(403);
    expect((await post("/api/v1/health", "https://other.example")).status).toBe(403);
  });

  it("lets the web origin reach the API", async () => {
    // The stub router matches nothing, so reaching the handler answers 404.
    expect((await post("/api/v1/groups", "https://rakoi.app")).status).toBe(404);
  });

  it("leaves /api/auth/* to Better Auth", async () => {
    expect((await post("/api/auth/sign-in/email", "https://other.example")).status).toBe(200);
  });
});
