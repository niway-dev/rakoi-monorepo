import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export const groupBalancesKeys = {
  all: ["group-balances"] as const,
  group: (groupId: string) => [...groupBalancesKeys.all, groupId] as const,
};

export const groupBalancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: groupBalancesKeys.group(groupId),
    queryFn: () => api.groups.getBalances({ groupId }),
  });
