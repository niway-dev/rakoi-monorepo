import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";
import { groupKeys } from "@/hooks/use-groups";

export function useUpdateGroup(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; category: string }) =>
      api.groups.updateGroup({ groupId, ...data }),
    onSuccess: () => {
      toast.success("Group updated");
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
    onError: (error) => {
      captureException(error, { source: "update_group" });
      toast.error("Failed to update group");
    },
  });
}
