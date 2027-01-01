import { useQueryClient } from "@tanstack/react-query";
import { groupBalancesKeys } from "@/hooks/use-group-balances";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";

/** A change to a group shows on its screen and in the list of groups. */
export function useGroupRefresh() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [groupDetailKeys.all, groupBalancesKeys.all, groupKeys.all].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
}
