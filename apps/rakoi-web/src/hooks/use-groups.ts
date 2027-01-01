import { queryOptions, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Currency } from "@rakoi/domain/constants";
import { api } from "@/lib/api-client";
import { track, captureException } from "@/lib/analytics";

export const groupKeys = {
  all: ["groups"] as const,
  list: () => [...groupKeys.all, "list"] as const,
};

export const groupsQueryOptions = () =>
  queryOptions({
    queryKey: groupKeys.list(),
    queryFn: () => api.groups.listGroups({}),
    // The loader, the sidebar and the groups screen ask moments apart. Changes
    // made here invalidate the list, so this only delays what others change.
    staleTime: 30_000,
    // The screens that show the list say when it fails, so no toast on top.
    meta: { reportsOwnErrors: true },
  });

export function useGroups() {
  return useQuery(groupsQueryOptions());
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; description?: string; currencyCode?: Currency }) => {
      const result = await api.groups.createGroup(data);
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("group_created");
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
    onError: (error) => {
      track("group_create_failed");
      captureException(error, { source: "create_group" });
    },
  });
}

export function useJoinGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { inviteCode: string; claimMemberId?: string }) => {
      const result = await api.groups.joinGroup(input);
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("group_joined");
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
    onError: (error) => {
      track("group_join_failed");
      captureException(error, { source: "join_group" });
    },
  });
}
