// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import handler from "@tanstack/react-start/server-entry";
import server from "../server";

vi.mock("@tanstack/react-start/server-entry", () => ({
  default: { fetch: vi.fn() },
  createServerEntry: <T>(entry: T) => entry,
}));

describe("server entry", () => {
  it("adds the security headers to whatever Start responds", async () => {
    vi.mocked(handler.fetch).mockResolvedValue(
      Response.redirect("https://rakoi.app/auth/login", 307),
    );
    const request = new Request("https://rakoi.app/groups");

    const response = await server.fetch(request);

    expect(handler.fetch).toHaveBeenCalledWith(request);
    expect(response.status).toBe(307);
    expect(response.headers.get("Location")).toBe("https://rakoi.app/auth/login");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  });
});
