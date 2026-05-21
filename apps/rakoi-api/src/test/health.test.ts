import { describe, expect, it } from "vitest";
import { req } from "./helpers";

describe("GET /api/v1/health", () => {
  it("returns healthy status with timestamp", async () => {
    const res = await req("/api/v1/health");

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; timestamp: string };
    expect(body.status).toBe("healthy");
    expect(typeof body.timestamp).toBe("string");
    expect(new Date(body.timestamp).toString()).not.toBe("Invalid Date");
  });
});
