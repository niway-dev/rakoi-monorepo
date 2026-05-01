import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toggleGroupPin } from "@/server-functions/toggle-group-pin";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";
import { groupKeys } from "@/hooks/use-groups";

export function usePinGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => toggleGroupPin({ data: { groupId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
    onError: (error) => {
      captureException(error, { source: "toggle_group_pin" });
      toast.error("Failed to pin group");
    },
  });
}
