import type { MutationOptions, QueryClient } from "@tanstack/react-query";

import { walletKeys } from "./query-keys";
import type { RecurringBill } from "./types";

export interface UpdateBillVariables {
  id: string;
  active: boolean;
}

export interface ToggleBillContext {
  id: string;
  previous: boolean;
}

/** Move one switch in the cached list before the server answers. */
export function applyBillToggle(
  qc: QueryClient,
  { id, active }: UpdateBillVariables,
): ToggleBillContext | undefined {
  const bills = qc.getQueryData<RecurringBill[]>(walletKeys.bills);
  const current = bills?.find((bill) => bill.id === id);
  if (!current) return undefined;
  qc.setQueryData<RecurringBill[]>(walletKeys.bills, (old) =>
    old?.map((bill) => (bill.id === id ? { ...bill, active } : bill)),
  );
  return { id, previous: current.active };
}

/** Restore only the bill this request changed, leaving other toggles alone. */
export function rollbackBillToggle(qc: QueryClient, context: ToggleBillContext | undefined): void {
  if (!context) return;
  qc.setQueryData<RecurringBill[]>(walletKeys.bills, (old) =>
    old?.map((bill) => (bill.id === context.id ? { ...bill, active: context.previous } : bill)),
  );
}

/** Whether the bill has a PATCH in flight, read from the client so it survives remounts. */
export function isBillPending(qc: QueryClient, id: string): boolean {
  return (
    qc.isMutating({
      mutationKey: walletKeys.updateBill,
      predicate: (mutation) =>
        (mutation.state.variables as UpdateBillVariables | undefined)?.id === id,
    }) > 0
  );
}

/** Drop earlier failures when a new toggle starts, so only its own error shows. */
export function clearFailedBillToggles(qc: QueryClient): void {
  const cache = qc.getMutationCache();
  for (const mutation of cache.findAll({
    mutationKey: walletKeys.updateBill,
    status: "error",
  })) {
    cache.remove(mutation);
  }
}

/** Mutation callbacks shared by the hook and its cache-level tests. */
export function billToggleHandlers(
  qc: QueryClient,
): Omit<
  MutationOptions<RecurringBill, Error, UpdateBillVariables, ToggleBillContext | undefined>,
  "mutationFn"
> {
  return {
    mutationKey: walletKeys.updateBill,
    onMutate: async (variables: UpdateBillVariables) => {
      await qc.cancelQueries({ queryKey: walletKeys.bills });
      return applyBillToggle(qc, variables);
    },
    onError: (
      _error: unknown,
      _variables: UpdateBillVariables,
      context: ToggleBillContext | undefined,
    ) => {
      rollbackBillToggle(qc, context);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
  };
}
