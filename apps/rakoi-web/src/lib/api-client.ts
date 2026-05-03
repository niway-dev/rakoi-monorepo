import { createORPCClient } from "@orpc/client";
import { OpenAPILink } from "@orpc/openapi-client/fetch";
import { contract } from "@rakoi/api-contract";
import type { Contract, ContractRouterClient } from "@rakoi/api-contract";
import { apiFetch } from "@/lib/api-fetch";

type ApiClient = ContractRouterClient<Contract>;

function makeLink(baseUrl: string, cookie?: string): OpenAPILink<Record<never, never>> {
  const fetchFn: typeof fetch = cookie
    ? async (input, init) => {
        const req = input instanceof Request ? input : new Request(String(input), init);
        const headers = new Headers(req.headers);
        headers.set("cookie", cookie);
        return apiFetch(new Request(req, { headers }));
      }
    : (apiFetch as unknown as typeof fetch);
  return new OpenAPILink(contract, { url: baseUrl, fetch: fetchFn });
}

// Client-side: relative URL, browser handles cookies automatically
export const api = createORPCClient(makeLink("/api/v1")) as ApiClient;

// Server-side (SSR loaders): absolute URL + explicit cookie forwarding
// Usage in a loader:
//   import { getRequestUrl, getRequestHeaders } from "@tanstack/react-start/server";
//   const { origin } = getRequestUrl();
//   const cookie = getRequestHeaders().get("cookie") ?? "";
//   return createServerApi(origin, cookie).groups.listGroups({});
export function createServerApi(origin: string, cookie: string): ApiClient {
  return createORPCClient(makeLink(`${origin}/api/v1`, cookie)) as ApiClient;
}
