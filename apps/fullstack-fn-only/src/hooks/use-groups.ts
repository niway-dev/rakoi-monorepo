import { queryOptions, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listGroups } from "@/server-functions/list-groups";
import { createGroup } from "@/server-functions/create-group";
import { joinGroup } from "@/server-functions/join-group";

export const groupKeys = {
  all: ["groups"] as const,
  list: () => [...groupKeys.all, "list"] as const,
};

export const groupsQueryOptions = () =>
  queryOptions({
    queryKey: groupKeys.list(),
    queryFn: () => listGroups(),
  });

export function useGroups() {
  return useQuery(groupsQueryOptions());
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; description?: string; currencyCode?: string }) => {
      const result = await createGroup({ data });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}

export function useJoinGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (inviteCode: string) => {
      const result = await joinGroup({ data: { inviteCode } });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}
