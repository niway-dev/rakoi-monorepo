/**
 * Headers for the server-side session lookup, taken from the visitor's request.
 *
 * The API rate-limits by `cf-connecting-ip`; without it every server-rendered
 * page load would count against one shared bucket.
 */
export function sessionLookupHeaders(inbound: Headers): Record<string, string> | null {
  const cookie = inbound.get("cookie");
  if (!cookie) return null;

  const clientIp = inbound.get("cf-connecting-ip");
  return clientIp ? { cookie, "cf-connecting-ip": clientIp } : { cookie };
}
