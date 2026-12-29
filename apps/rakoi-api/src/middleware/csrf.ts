import type { MiddlewareHandler } from "hono";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const APP_PROTOCOLS = new Set(["mobile:", "exp:"]);
const WEB_PROTOCOLS = new Set(["http:", "https:"]);

type RequestSource = {
  method: string;
  headers: Headers;
  url: string;
  allowedOrigins: readonly string[];
};

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function webOrigin(value: string): string | null {
  const url = parseUrl(value);
  return url && WEB_PROTOCOLS.has(url.protocol) ? url.origin : null;
}

/**
 * The origin the browser used to reach us. The web Worker proxy always
 * overwrites the forwarded headers, and behind the Service Binding the request
 * URL is only a placeholder, so it counts only when nothing was forwarded.
 */
function ownOrigin(headers: Headers, requestUrl: string): string | null {
  const host = headers.get("x-forwarded-host");
  if (host === null) return webOrigin(requestUrl);

  const proto = headers.get("x-forwarded-proto");
  if (proto !== "http" && proto !== "https") return null;
  if (/[\s,/\\?#@]/.test(host)) return null;

  return webOrigin(`${proto}://${host}`);
}

export function isRequestAllowed({ method, headers, url, allowedOrigins }: RequestSource): boolean {
  if (SAFE_METHODS.has(method)) return true;

  const origin = headers.get("origin");

  // Native and server-side callers send neither header.
  if (origin === null) {
    const site = headers.get("sec-fetch-site");
    return site === null || site === "same-origin";
  }

  // Also rejects the literal "null" that sandboxed and opaque contexts send.
  const source = parseUrl(origin);
  if (!source) return false;

  // Checked by protocol: the parsed `.origin` of a custom scheme is "null".
  if (APP_PROTOCOLS.has(source.protocol)) return true;
  if (!WEB_PROTOCOLS.has(source.protocol)) return false;

  return (
    source.origin === ownOrigin(headers, url) ||
    allowedOrigins.some((allowed) => webOrigin(allowed) === source.origin)
  );
}

/** Rejects state-changing requests that another website makes with a user's cookies. */
export function csrfProtection(allowedOrigins: readonly string[]): MiddlewareHandler {
  return async (c, next) => {
    const { method, headers, url } = c.req.raw;

    if (!isRequestAllowed({ method, headers, url, allowedOrigins })) {
      return c.json({ data: null, error: { message: "Forbidden" } }, 403);
    }

    await next();
  };
}
