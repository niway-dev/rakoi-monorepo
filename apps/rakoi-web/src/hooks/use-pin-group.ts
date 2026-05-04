import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";
import { groupKeys } from "@/hooks/use-groups";

export function usePinGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => api.groups.toggleGroupPin({ groupId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
    onError: (error) => {
      captureException(error, { source: "toggle_group_pin" });
      toast.error("Failed to pin group");
    },
  });
}
