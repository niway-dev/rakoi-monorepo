import { queryOptions, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export const groupDetailKeys = {
  all: ["group-detail"] as const,
  detail: (groupId: string) => [...groupDetailKeys.all, groupId] as const,
};

export const groupDetailQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: groupDetailKeys.detail(groupId),
    queryFn: () => api.groups.getGroupDetail({ groupId }),
  });

export function useGroupDetail(groupId: string) {
  return useQuery(groupDetailQueryOptions(groupId));
}
