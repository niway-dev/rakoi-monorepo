import type { ApiEnvelope } from "./types";

/**
 * Unwrap the `{ data, error }` envelope every rakoi API route returns, throwing
 * the API message on failure. Pure (no RN/network imports) so it's unit-tested
 * in isolation.
 */
export function unwrap<T>(res: ApiEnvelope<T>): T {
  if (res.error || res.data === null) {
    throw new Error(res.error?.message ?? "Request failed");
  }
  return res.data;
}
