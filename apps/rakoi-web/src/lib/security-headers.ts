/**
 * Headers for every response of the web app. `public/_headers` repeats them for
 * static assets, which Cloudflare serves without running the Worker.
 *
 * No `script-src` yet: TanStack Start's inline hydration scripts and PostHog
 * need a nonce first. See docs/features/api-security.md.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy":
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
};

/** Returns a copy of `response`: Workers responses can have immutable headers. */
export function withSecurityHeaders(response: Response): Response {
  const secured = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    secured.headers.set(name, value);
  }
  return secured;
}
