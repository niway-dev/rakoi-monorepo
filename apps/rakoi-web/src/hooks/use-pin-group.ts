import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";
import { groupKeys, groupsQueryOptions } from "@/hooks/use-groups";
import { groupDetailQueryOptions } from "@/hooks/use-group-detail";

export function usePinGroup() {
  const queryClient = useQueryClient();
  const t = useTranslations("groups");
  return useMutation({
    mutationFn: (groupId: string) => api.groups.toggleGroupPin({ groupId }),
    onMutate: async (groupId: string) => {
      await queryClient.cancelQueries({ queryKey: groupKeys.list() });
      const previous = queryClient.getQueryData(groupsQueryOptions().queryKey);
      queryClient.setQueryData(groupsQueryOptions().queryKey, (old: typeof previous) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map((g) =>
            g.id === groupId
              ? { ...g, pinnedAt: g.pinnedAt ? null : new Date().toISOString() }
              : g,
          ),
        };
      });
      return { previous };
    },
    onError: (error, _groupId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(groupsQueryOptions().queryKey, context.previous);
      }
      captureException(error, { source: "toggle_group_pin" });
      toast.error(t("pinFailed"));
    },
    onSuccess: (result, groupId) => {
      const pinned = result?.data?.pinned ?? false;
      const now = new Date().toISOString();

      // Confirm the groups list optimistic update with the server-verified state
      const listSnapshot = queryClient.getQueryData(groupsQueryOptions().queryKey);
      queryClient.setQueryData(groupsQueryOptions().queryKey, (old: typeof listSnapshot) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map((g) =>
            g.id === groupId ? { ...g, pinnedAt: pinned ? (g.pinnedAt ?? now) : null } : g,
          ),
        };
      });

      // Patch group detail cache in-place (uses userPinnedAt, not pinnedAt) — no refetch
      const detailSnapshot = queryClient.getQueryData(groupDetailQueryOptions(groupId).queryKey);
      queryClient.setQueryData(
        groupDetailQueryOptions(groupId).queryKey,
        (old: typeof detailSnapshot) => {
          if (!old?.data) return old;
          return {
            ...old,
            data: {
              ...old.data,
              group: {
                ...old.data.group,
                userPinnedAt: pinned ? (old.data.group.userPinnedAt ?? now) : null,
              },
            },
          };
        },
      );
    },
  });
}
