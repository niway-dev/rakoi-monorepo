import { useQueryClient } from "@tanstack/react-query";
import { groupBalancesKeys } from "@/hooks/use-group-balances";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";

/** A payment moves the debts, the group's totals and the list of groups. */
export function usePaymentRefresh() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [groupDetailKeys.all, groupBalancesKeys.all, groupKeys.all].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
}
