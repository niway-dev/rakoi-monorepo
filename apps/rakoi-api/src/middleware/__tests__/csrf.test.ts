import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { os } from "@orpc/server";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { z } from "zod";
import { csrfProtection, isRequestAllowed } from "../csrf";

const ALLOWED_ORIGINS = ["https://rakoi.app"];
// What the API sees behind the Service Binding: a placeholder host over plain HTTP.
const BINDING_URL = "http://internal/api/v1/groups";

function check(
  headers: Record<string, string>,
  {
    method = "POST",
    url = BINDING_URL,
    allowedOrigins = ALLOWED_ORIGINS,
  }: { method?: string; url?: string; allowedOrigins?: readonly string[] } = {},
) {
  return isRequestAllowed({ method, headers: new Headers(headers), url, allowedOrigins });
}

const forwarded = (host: string, proto = "https") => ({
  "x-forwarded-host": host,
  "x-forwarded-proto": proto,
});

describe("isRequestAllowed", () => {
  it.each(["GET", "HEAD", "OPTIONS"])("allows %s from another origin", (method) => {
    expect(check({ origin: "https://other.example" }, { method })).toBe(true);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])("rejects %s from another origin", (method) => {
    expect(check({ origin: "https://other.example" }, { method })).toBe(false);
  });

  it("allows an origin in the allow list", () => {
    expect(check({ origin: "https://rakoi.app" })).toBe(true);
  });

  it("normalises allow list entries before comparing", () => {
    expect(
      check({ origin: "https://rakoi.app" }, { allowedOrigins: ["https://RAKOI.app:443/"] }),
    ).toBe(true);
  });

  it.each(["https://rakoi.app.evil.example", "https://evil-rakoi.app", "https://rakoi.ap"])(
    "rejects the lookalike origin %s",
    (origin) => {
      expect(check({ origin })).toBe(false);
    },
  );

  it.each(["null", "", "not a url"])("rejects the origin %j", (origin) => {
    expect(check({ origin })).toBe(false);
  });

  it("rejects the right host over the wrong scheme", () => {
    expect(check({ origin: "http://rakoi.app" })).toBe(false);
  });

  it("allows the request's own origin when nothing was forwarded", () => {
    const url = "http://localhost:3101/api/v1/groups";
    expect(check({ origin: "http://localhost:3101" }, { url })).toBe(true);
    expect(check({ origin: "http://localhost:3102" }, { url })).toBe(false);
  });

  it.each(["www.rakoi.app", "preview-123.example.workers.dev"])(
    "takes the own origin from the forwarded headers for %s",
    (host) => {
      expect(check({ origin: `https://${host}`, ...forwarded(host) })).toBe(true);
      expect(check({ origin: `http://${host}`, ...forwarded(host) })).toBe(false);
    },
  );

  it("does not trust the binding URL once a host was forwarded", () => {
    expect(check({ origin: "http://internal", ...forwarded("www.rakoi.app") })).toBe(false);
  });

  it.each([
    ["a list of hosts", forwarded("www.rakoi.app, other.example")],
    ["a host with a path", forwarded("www.rakoi.app/other")],
    ["a host with credentials", forwarded("other@www.rakoi.app")],
    ["an unsupported scheme", forwarded("www.rakoi.app", "ftp")],
    ["a list of schemes", forwarded("www.rakoi.app", "https,http")],
    ["no scheme", { "x-forwarded-host": "www.rakoi.app" }],
  ])("derives no own origin from %s", (_label, headers) => {
    expect(check({ origin: "https://www.rakoi.app", ...headers })).toBe(false);
  });

  it.each(["mobile://", "exp://192.168.1.10:8081"])("allows the app scheme %s", (origin) => {
    expect(check({ origin })).toBe(true);
  });

  it.each(["file://", "chrome-extension://abcdef"])("rejects the scheme %s", (origin) => {
    expect(check({ origin })).toBe(false);
  });

  it("is not widened by allow list entries that are not web origins", () => {
    const allowedOrigins = ["mobile://", "exp://*", "*", ""];
    expect(check({ origin: "https://other.example" }, { allowedOrigins })).toBe(false);
    expect(check({ origin: "null" }, { allowedOrigins })).toBe(false);
  });

  it("allows a request without Origin or Sec-Fetch-Site (mobile app and SSR)", () => {
    expect(check({})).toBe(true);
  });

  it("allows a same-origin fetch without Origin", () => {
    expect(check({ "sec-fetch-site": "same-origin" })).toBe(true);
  });

  it.each(["cross-site", "same-site", "none"])(
    "rejects Sec-Fetch-Site %s without Origin",
    (site) => {
      expect(check({ "sec-fetch-site": site })).toBe(false);
    },
  );
});

describe("csrfProtection in front of the oRPC handler", () => {
  function buildApp() {
    const createThing = vi.fn(() => ({ ok: true }));
    const openAPIHandler = new OpenAPIHandler({
      createThing: os
        .route({ method: "POST", path: "/things" })
        .input(z.object({ name: z.string() }))
        .handler(createThing),
    });

    const app = new Hono();
    app.use("/api/v1/*", csrfProtection(ALLOWED_ORIGINS));
    app.all("/api/v1/*", async (c) => {
      const { matched, response } = await openAPIHandler.handle(c.req.raw, { prefix: "/api/v1" });
      return matched ? response : c.notFound();
    });

    return { app, createThing };
  }

  const post = (app: Hono, origin: string, contentType: string, body: string) =>
    app.request("https://rakoi.app/api/v1/things", {
      method: "POST",
      headers: { origin, cookie: "session=abc", "content-type": contentType },
      body,
    });

  it("answers 403 to a cross-site form post without running the handler", async () => {
    const { app, createThing } = buildApp();

    const res = await post(
      app,
      "https://other.example",
      "application/x-www-form-urlencoded",
      "name=x",
    );

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ data: null, error: { message: "Forbidden" } });
    expect(createThing).not.toHaveBeenCalled();
  });

  it("lets a same-origin JSON post through", async () => {
    const { app, createThing } = buildApp();

    const res = await post(app, "https://rakoi.app", "application/json", '{"name":"x"}');

    expect(res.status).toBe(200);
    expect(createThing).toHaveBeenCalledTimes(1);
  });
});
