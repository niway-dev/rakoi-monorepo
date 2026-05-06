import { queryOptions, useQuery } from "@tanstack/react-query";
import { getGroupBalances } from "@/server-functions/get-group-balances";

export const groupBalancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["groups", groupId, "balances"] as const,
    queryFn: () => getGroupBalances({ data: { groupId } }),
    enabled: Boolean(groupId),
    staleTime: 30_000,
  });

export function useGroupBalances(groupId: string | null) {
  return useQuery({
    ...groupBalancesQueryOptions(groupId ?? ""),
    enabled: Boolean(groupId),
  });
}
