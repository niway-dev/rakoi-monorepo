import { describe, expect, it } from "vitest";
import { authed, req, signInAndGetCookie, signUpAndGetCookie, uniqueEmail } from "./helpers";

describe("POST /api/auth/sign-up/email", () => {
  it("creates a user and sets a session cookie", async () => {
    const email = uniqueEmail("signup");
    const res = await req("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "password123", name: "Signup User" }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toMatch(/better-auth\.session_token=/);
    const body = (await res.json()) as { user: { id: string; email: string } };
    expect(body.user.email).toBe(email);
    expect(typeof body.user.id).toBe("string");
  });

  it("rejects duplicate email", async () => {
    const email = uniqueEmail("dup");
    await signUpAndGetCookie(email);

    const res = await req("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "password123", name: "Dup" }),
    });

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});

describe("POST /api/auth/sign-in/email", () => {
  it("signs in with valid credentials and returns a cookie", async () => {
    const email = uniqueEmail("signin");
    await signUpAndGetCookie(email);

    const cookie = await signInAndGetCookie(email);

    expect(cookie).toMatch(/^better-auth\.session_token=/);
  });

  it("rejects wrong password", async () => {
    const email = uniqueEmail("badpass");
    await signUpAndGetCookie(email, "password123");

    const res = await req("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "wrong-password" }),
    });

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  it("rejects unknown email", async () => {
    const res = await req("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: uniqueEmail("nobody"),
        password: "password123",
      }),
    });

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});

describe("GET /api/auth/get-session", () => {
  it("returns the session for a valid cookie", async () => {
    const email = uniqueEmail("getsession");
    const cookie = await signUpAndGetCookie(email);

    const res = await req("/api/auth/get-session", authed(cookie));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { user?: { email: string } } | null;
    expect(body?.user?.email).toBe(email);
  });

  it("returns null/empty for missing cookie", async () => {
    const res = await req("/api/auth/get-session");
    expect(res.status).toBe(200);
    const body = (await res.json()) as unknown;
    // Better Auth returns null (or {}) when no session — never a populated user
    if (body && typeof body === "object" && "user" in body) {
      expect((body as { user: unknown }).user).toBeFalsy();
    }
  });
});

describe("POST /api/auth/sign-out", () => {
  it("invalidates the session", async () => {
    const email = uniqueEmail("signout");
    const cookie = await signUpAndGetCookie(email);

    const signOutRes = await req("/api/auth/sign-out", authed(cookie, { method: "POST" }));
    expect(signOutRes.status).toBeLessThan(400);

    // After sign-out, the same cookie should no longer resolve a session
    const sessionRes = await req("/api/auth/get-session", authed(cookie));
    expect(sessionRes.status).toBe(200);
    const body = (await sessionRes.json()) as { user?: unknown } | null;
    if (body && typeof body === "object" && "user" in body) {
      expect(body.user).toBeFalsy();
    }
  });
});

describe("GET /api/auth/expo-authorization-proxy", () => {
  it("returns 404", async () => {
    const res = await req("/api/auth/expo-authorization-proxy");

    expect(res.status).toBe(404);
  });

  it("returns 404 with a trailing slash", async () => {
    const res = await req("/api/auth/expo-authorization-proxy/");

    expect(res.status).toBe(404);
  });
});
