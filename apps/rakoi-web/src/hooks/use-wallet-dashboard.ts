import { useQuery } from "@tanstack/react-query";
import { today } from "@/components/v2/add/days";
import { orpc } from "@/lib/api-client";

/**
 * A wallet month as every reader of it asks for it. A query keeps the `meta` of
 * whoever read it last, so they all have to say the same: the month screen shows
 * the failure itself, and no toast goes on top.
 */
export const walletMonthOptions = (month: string) => ({
  ...orpc.wallet.getDashboard.queryOptions({ input: monthInput(month) }),
  meta: { reportsOwnErrors: true },
});

/**
 * Asking for an earlier month, say which one this is: a bill created since then
 * must not get an entry in it. Only the browser knows.
 */
function monthInput(month: string) {
  const here = typeof document === "undefined" ? undefined : today().slice(0, 7);
  return here && month < here ? { month, currentMonth: here } : { month };
}

/** The recurring bills, as the wallet's tabs and the edit sheet all read them. */
export const walletBillsOptions = () => ({
  ...orpc.wallet.listBills.queryOptions({ input: {} }),
  meta: { reportsOwnErrors: true },
});

/** My share of what repeats in my groups. */
export const groupRecurringOptions = () => ({
  ...orpc.wallet.getGroupRecurring.queryOptions({ input: {} }),
  meta: { reportsOwnErrors: true },
});

export function useWalletDashboard(month: string) {
  return useQuery(walletMonthOptions(month));
}

export function useWalletEntries(month?: string) {
  return useQuery(orpc.wallet.listEntries.queryOptions({ input: { month } }));
}
