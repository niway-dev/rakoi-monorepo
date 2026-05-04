import { createORPCClient } from "@orpc/client";
import { OpenAPILink } from "@orpc/openapi-client/fetch";
import { contract } from "@rakoi/api-contract";
import type { Contract, ContractRouterClient } from "@rakoi/api-contract";
import { clientEnv } from "@/env/client";

type ApiClient = ContractRouterClient<Contract>;

const isBrowser = typeof document !== "undefined";

// OpenAPILink requires an absolute URL. Browser uses window.location.origin;
// SSR Worker uses VITE_PUBLIC_APP_URL (set to the dev server URL locally, prod domain in prod).
const apiBaseUrl = isBrowser
  ? `${window.location.origin}/api/v1`
  : `${clientEnv.VITE_PUBLIC_APP_URL}/api/v1`;

// In SSR: forward the incoming request's session cookie and use apiFetch (Service Binding
// in prod, plain fetch in dev). Dynamic import keeps cloudflare:workers out of client bundle.
async function ssrFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const [{ getRequestHeaders }, { apiFetch }] = await Promise.all([
    import("@tanstack/react-start/server"),
    import("@/lib/api-fetch"),
  ]);
  const req = input instanceof Request ? input : new Request(String(input), init);
  const headers = new Headers(req.headers);
  const cookie = getRequestHeaders().get("cookie") ?? "";
  if (cookie) headers.set("cookie", cookie);
  return apiFetch(new Request(req, { headers }));
}

// Singleton used everywhere. In SSR: ssrFetch forwards cookies automatically.
// In browser: native fetch sends cookies via the browser's cookie jar.
export const api = createORPCClient(
  new OpenAPILink(contract, {
    url: apiBaseUrl,
    fetch: isBrowser ? undefined : ssrFetch,
  }),
) as ApiClient;

// For SSR loaders that need explicit cookie control (e.g. when origin differs).
export function createServerApi(origin: string, cookie: string): ApiClient {
  const fetchFn: typeof fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const headers = new Headers(req.headers);
    headers.set("cookie", cookie);
    return fetch(new Request(req, { headers }));
  };
  return createORPCClient(
    new OpenAPILink(contract, { url: `${origin}/api/v1`, fetch: fetchFn }),
  ) as ApiClient;
}
