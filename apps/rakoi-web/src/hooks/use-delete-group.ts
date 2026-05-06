import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteGroup } from "@/server-functions/delete-group";
import { toast } from "sonner";
import { captureException, track } from "@/lib/analytics";
import { groupKeys } from "@/hooks/use-groups";
import { useNavigate } from "@tanstack/react-router";

export function useDeleteGroup() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async (groupId: string) => {
      const result = await deleteGroup({ data: { groupId } });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("group_deleted");
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      navigate({ to: "/groups" });
      toast.success("Group deleted");
    },
    onError: (error) => {
      captureException(error, { source: "delete_group" });
      toast.error("Failed to delete group");
    },
  });
}
