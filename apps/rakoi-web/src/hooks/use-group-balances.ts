import { queryOptions, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export const groupBalancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["groups", groupId, "balances"] as const,
    queryFn: () => api.groups.getBalances({ groupId }),
    enabled: Boolean(groupId),
    staleTime: 30_000,
  });

export function useGroupBalances(groupId: string | null) {
  return useQuery({
    ...groupBalancesQueryOptions(groupId ?? ""),
    enabled: Boolean(groupId),
  });
}
