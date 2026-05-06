import { QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";

// Create a new QueryClient per request (required for SSR)
export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        captureException(error, {
          source: "react_query",
          queryKey: JSON.stringify(query.queryKey),
        });
        console.error("[QueryCache]", error);
        toast.error("Something went wrong. Please try again.", {
          action: {
            label: "retry",
            onClick: query.invalidate,
          },
        });
      },
    }),
  });
}
