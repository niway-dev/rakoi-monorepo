const DEFAULT_REDIRECT = "/groups";

// Never resolves, so a target that changes the origin is visible.
const PLACEHOLDER_ORIGIN = "https://rakoi.invalid";

// Backslashes count as slashes in a browser URL, and tabs and newlines are
// dropped from it, so both can turn a path into another host.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARACTERS = /[\\\u0000-\u001f\u007f]/;

// The router matches paths after decoding them and ignoring case.
const AUTH_PATH = /^\/auth(\/|$)/i;

function decoded(pathname: string): string {
  try {
    return decodeURI(pathname);
  } catch {
    return pathname;
  }
}

/**
 * The `redirect` search param is written by whoever built the link. Returns it
 * only when it is a path on this site, and not an auth page (a signed-in user
 * would loop there); otherwise the default landing page.
 */
export function safeRedirect(target: string | undefined): string {
  if (!target?.startsWith("/") || UNSAFE_CHARACTERS.test(target)) {
    return DEFAULT_REDIRECT;
  }

  // A protocol-relative target with a broken host does not parse at all.
  if (!URL.canParse(target, PLACEHOLDER_ORIGIN)) {
    return DEFAULT_REDIRECT;
  }

  const url = new URL(target, PLACEHOLDER_ORIGIN);
  const leavesSite = url.origin !== PLACEHOLDER_ORIGIN || url.pathname.startsWith("//");
  if (leavesSite || AUTH_PATH.test(decoded(url.pathname))) {
    return DEFAULT_REDIRECT;
  }

  return url.pathname + url.search + url.hash;
}
