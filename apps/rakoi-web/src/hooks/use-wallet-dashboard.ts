import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/lib/api-client";

export function useWalletDashboard(month?: string) {
  return useQuery(orpc.wallet.getDashboard.queryOptions({ input: { month } }));
}

export function useWalletEntries(month?: string) {
  return useQuery(orpc.wallet.listEntries.queryOptions({ input: { month } }));
}
