import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { createElement } from "react";
import { toast } from "@rakoi/web-ui";
import { CommonMessage } from "@/components/common-message";
import { pendingCountKey } from "@/hooks/use-pending-count";
import { captureException } from "@/lib/analytics";

// Create a new QueryClient per request (required for SSR)
export function createQueryClient() {
  const queryClient: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // In SSR, don't auto-fetch — only loader-prefetched data (ensureQueryData) is used.
        // Cookies aren't forwarded to the api singleton, so unauthenticated fetches would 401.
        // The browser hydrates and fetches normally after mount.
        // Disable auto-fetch in SSR (Cloudflare Worker): no browser cookie jar, no document.
        // Loaders use ensureQueryData (bypasses enabled). Browser hydration re-enables.
        enabled: typeof document !== "undefined",
      },
    },
    mutationCache: new MutationCache({
      // Whatever was just done may have changed what is waiting on the person.
      // A failed one too: it may have done part of its work.
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: pendingCountKey() });
      },
    }),
    queryCache: new QueryCache({
      onError: (error, query) => {
        captureException(error, {
          source: "react_query",
          queryKey: JSON.stringify(query.queryKey),
        });
        console.error("[QueryCache]", error);
        if (query.meta?.reportsOwnErrors) return;
        toast.error(createElement(CommonMessage, { name: "error" }), {
          action: {
            label: createElement(CommonMessage, { name: "retry" }),
            onClick: () =>
              void queryClient.refetchQueries({ queryKey: query.queryKey, exact: true }),
          },
        });
      },
    }),
  });
  return queryClient;
}
