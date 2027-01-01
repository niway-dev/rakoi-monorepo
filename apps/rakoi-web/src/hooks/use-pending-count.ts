import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { today } from "@/components/v2/add/days";
import { orpc } from "@/lib/api-client";

/** How often it is asked again, for what others do. */
const REFRESH_MS = 120_000;

/** Every day's count, to refresh or forget them together. */
export const pendingCountKey = () => orpc.inbox.getPendingCount.key();

/**
 * How many things are waiting on the person, and 0 while that is not known. Any
 * mutation refreshes it: see `createQueryClient`.
 */
export function usePendingCount() {
  // Only the browser knows the person's day.
  const hydrated = useHydrated();
  const query = useQuery({
    ...orpc.inbox.getPendingCount.queryOptions({ input: { today: today() } }),
    enabled: hydrated,
    refetchInterval: REFRESH_MS,
    // Only a hint on the way to the Inbox, which says itself what did not load.
    meta: { reportsOwnErrors: true },
  });
  // A number that could not be refreshed may be wrong, so none is shown.
  if (query.isError || query.data?.error) return 0;
  return query.data?.data?.count ?? 0;
}
