import { useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { groupBalancesQueryOptions } from "@/hooks/use-group-balances";
import { useGroups } from "@/hooks/use-groups";
import { walletBillsOptions, walletMonthOptions } from "@/hooks/use-wallet-dashboard";
import { pendingRequestsQueryOptions } from "../shell/friends-panel";
import { shiftMonth } from "../wallet/month-model";
import { useDays } from "../wallet/use-days";
import { buildInbox, type BillItem, type InboxGroup } from "./inbox-model";

/** How often the balances and friend requests are asked again, for what others do. */
const REFRESH_MS = 120_000;

/** A first load that never got there still counts while it is tried again. */
const hasFailed = (query: UseQueryResult<{ error: unknown } | undefined>) =>
  query.isError || !!query.data?.error || (!query.data && query.isFetched);

const again = (queries: UseQueryResult<{ error: unknown } | undefined>[]) => () => {
  for (const query of queries) if (hasFailed(query)) void query.refetch();
};

/**
 * Everything the Inbox is made from, and what of it did not load. The sidebar
 * badge counts the same rows on the server (`getPendingCount`), so a change to
 * what is listed as waiting has to be made in both.
 *
 * It asks for the balances of every group that is not archived: a group's own
 * balance adds currencies together, so a zero there can still hide a debt or a
 * payment to confirm.
 */
export function useInbox({ unnamed, kept }: { unnamed: string; kept?: BillItem[] }) {
  const { today } = useDays();
  const month = today.slice(0, 7);

  const groupList = useGroups();
  const active = (groupList.data?.data ?? []).filter((group) => !group.archivedAt);
  const balances = useQueries({
    queries: active.map((group) => ({
      ...groupBalancesQueryOptions(group.id),
      staleTime: 30_000,
      refetchInterval: REFRESH_MS,
    })),
  });
  const thisMonth = useQuery(walletMonthOptions(month));
  const lastMonth = useQuery(walletMonthOptions(shiftMonth(month, -1)));
  const bills = useQuery(walletBillsOptions());
  const requests = useQuery({ ...pendingRequestsQueryOptions(), refetchInterval: REFRESH_MS });

  const groups: InboxGroup[] = active.map((group, index) => ({
    id: group.id,
    name: group.name,
    balances: balances[index]?.data?.data ?? null,
  }));
  const walletQueries = [thisMonth, lastMonth, bills];

  return {
    today,
    groups,
    inbox: buildInbox(
      {
        groups,
        pendingBills: [lastMonth, thisMonth].flatMap((q) => q.data?.data?.pendingBills ?? []),
        bills: bills.data?.data ?? [],
        requests: requests.data?.data?.received ?? [],
        kept,
      },
      today,
      unnamed,
    ),
    loading: [groupList, ...balances, ...walletQueries, requests].some((q) => !q.isFetched),
    hasGroups: active.length > 0,
    failed: {
      groups: hasFailed(groupList),
      /** The names of the groups whose balances did not load. */
      balances: active.filter((_, i) => hasFailed(balances[i]!)).map((group) => group.name),
      bills: walletQueries.some(hasFailed),
      requests: hasFailed(requests),
    },
    /** Whether every group's figures are here, so a total can be given. */
    complete: !!groupList.data?.data && groups.every((group) => group.balances),
    retry: {
      groups: again([groupList]),
      balances: again(balances),
      bills: again(walletQueries),
      requests: again([requests]),
    },
  };
}
