// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { SECURITY_HEADERS, withSecurityHeaders } from "../security-headers";

const EXPECTED = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy":
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
};

describe("SECURITY_HEADERS", () => {
  it("is the agreed header list", () => {
    expect(SECURITY_HEADERS).toEqual(EXPECTED);
  });

  it("is repeated in public/_headers for static assets", () => {
    const file = readFileSync(resolve(__dirname, "../../../public/_headers"), "utf8");
    const [path, ...lines] = file.trim().split("\n");

    expect(path).toBe("/*");
    expect(lines).toEqual(Object.entries(EXPECTED).map(([name, value]) => `  ${name}: ${value}`));
  });
});

describe("withSecurityHeaders", () => {
  const expectSecured = (response: Response) => {
    for (const [name, value] of Object.entries(EXPECTED)) {
      expect(response.headers.get(name)).toBe(value);
    }
  };

  it("adds every header and keeps status, body and existing headers", async () => {
    const response = withSecurityHeaders(
      new Response("<html></html>", {
        status: 404,
        headers: { "Content-Type": "text/html" },
      }),
    );

    expectSecured(response);
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toBe("text/html");
    expect(await response.text()).toBe("<html></html>");
  });

  it("works on a response whose headers are immutable", () => {
    const redirect = Response.redirect("https://rakoi.app/auth/login", 307);

    const response = withSecurityHeaders(redirect);

    expectSecured(response);
    expect(response.status).toBe(307);
    expect(response.headers.get("Location")).toBe("https://rakoi.app/auth/login");
    expect(redirect.headers.get("X-Frame-Options")).toBeNull();
  });

  it("keeps multiple Set-Cookie headers separate", () => {
    const headers = new Headers();
    headers.append("Set-Cookie", "a=1; Path=/; HttpOnly");
    headers.append("Set-Cookie", "b=2; Expires=Wed, 21 Oct 2026 07:28:00 GMT");

    const response = withSecurityHeaders(new Response(null, { headers }));

    expect(response.headers.getSetCookie()).toEqual([
      "a=1; Path=/; HttpOnly",
      "b=2; Expires=Wed, 21 Oct 2026 07:28:00 GMT",
    ]);
  });
});
