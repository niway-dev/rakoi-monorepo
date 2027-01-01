import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/lib/api-client";

/**
 * A wallet month as every reader of it asks for it. A query keeps the `meta` of
 * whoever read it last, so they all have to say the same: the month screen shows
 * the failure itself, and no toast goes on top.
 */
export const walletMonthOptions = (month: string) => ({
  ...orpc.wallet.getDashboard.queryOptions({ input: { month } }),
  meta: { reportsOwnErrors: true },
});

export function useWalletDashboard(month: string) {
  return useQuery(walletMonthOptions(month));
}

export function useWalletEntries(month?: string) {
  return useQuery(orpc.wallet.listEntries.queryOptions({ input: { month } }));
}
