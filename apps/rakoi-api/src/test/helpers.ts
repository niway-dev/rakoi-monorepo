import appExport from "../index";

const app = appExport as { fetch: (req: Request) => Promise<Response> };

const BASE_URL = "http://localhost";

export function req(path: string, init?: RequestInit): Promise<Response> {
  const url = path.startsWith("http") ? path : `${BASE_URL}${path}`;
  return app.fetch(new Request(url, init));
}

export type AuthCookie = string;

const SESSION_COOKIE = "better-auth.session_token";

function extractSessionCookie(setCookieHeader: string | null): AuthCookie {
  if (!setCookieHeader) return "";
  const match = setCookieHeader.match(new RegExp(`${SESSION_COOKIE.replace(".", "\\.")}=([^;]+)`));
  return match ? `${SESSION_COOKIE}=${match[1]}` : "";
}

export async function signUpAndGetCookie(
  email: string,
  password = "password123",
  name = "Test User",
): Promise<AuthCookie> {
  const res = await req("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, name }),
  });
  if (!res.ok) {
    throw new Error(`signUp failed: ${res.status} ${await res.text()}`);
  }
  return extractSessionCookie(res.headers.get("set-cookie"));
}

export async function signInAndGetCookie(
  email: string,
  password = "password123",
): Promise<AuthCookie> {
  const res = await req("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw new Error(`signIn failed: ${res.status} ${await res.text()}`);
  }
  return extractSessionCookie(res.headers.get("set-cookie"));
}

export function authed(cookie: AuthCookie, init?: RequestInit): RequestInit {
  return {
    ...init,
    headers: {
      ...init?.headers,
      cookie,
    },
  };
}

export const uniqueEmail = (prefix = "test"): string =>
  `${prefix}-${crypto.randomUUID().slice(0, 8)}@rakoi.test`;

export const uniqueName = (prefix = "Test"): string =>
  `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
