import { queryOptions, useQuery } from "@tanstack/react-query";
import { getGroup } from "@/server-functions/get-group";

export const groupDetailKeys = {
  all: ["group-detail"] as const,
  detail: (groupId: string) => [...groupDetailKeys.all, groupId] as const,
};

export const groupDetailQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: groupDetailKeys.detail(groupId),
    queryFn: () => getGroup({ data: { groupId } }),
  });

export function useGroupDetail(groupId: string) {
  return useQuery(groupDetailQueryOptions(groupId));
}
