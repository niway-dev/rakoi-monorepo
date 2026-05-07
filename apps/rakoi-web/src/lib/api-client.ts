import { createORPCClient } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { OpenAPILink } from "@orpc/openapi-client/fetch";
import type { JsonifiedClient } from "@orpc/openapi-client";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders, getRequestUrl } from "@tanstack/react-start/server";
import { contract, type Contract } from "@rakoi/api-contract";
import { apiFetch } from "@/lib/api-fetch";

type Client = JsonifiedClient<ContractRouterClient<Contract>>;

const getLink = createIsomorphicFn()
  .client(
    () =>
      new OpenAPILink(contract, {
        url: `${window.location.origin}/api/v1`,
        fetch: (req, init) => globalThis.fetch(req, { ...init, credentials: "include" }),
      }),
  )
  .server(
    () =>
      new OpenAPILink(contract, {
        url: () => `${getRequestUrl().origin}/api/v1`,
        fetch: (input, init) => {
          const req = input instanceof Request ? input : new Request(String(input), init);
          const headers = new Headers(req.headers);
          const cookie = getRequestHeaders().get("cookie") ?? "";
          if (cookie) headers.set("cookie", cookie);
          return apiFetch(new Request(req, { headers }));
        },
      }),
  );

export const api: Client = createORPCClient(getLink());
export const orpc = createTanstackQueryUtils(api);
