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

/** Lists of recurring bills: expenses and income live in separate caches. */
const BILL_KEYS = [walletKeys.bills, walletKeys.incomeBills] as const;

function findBill(qc: QueryClient, id: string): RecurringBill | undefined {
  for (const key of BILL_KEYS) {
    const bill = qc.getQueryData<RecurringBill[]>(key)?.find((item) => item.id === id);
    if (bill) return bill;
  }
  return undefined;
}

function setBillActive(qc: QueryClient, id: string, active: boolean): void {
  for (const key of BILL_KEYS) {
    const bills = qc.getQueryData<RecurringBill[]>(key);
    if (!bills?.some((bill) => bill.id === id)) continue;
    qc.setQueryData<RecurringBill[]>(key, (old) =>
      old?.map((bill) => (bill.id === id ? { ...bill, active } : bill)),
    );
  }
}

/** Move one switch in the cached list before the server answers. */
export function applyBillToggle(
  qc: QueryClient,
  { id, active }: UpdateBillVariables,
): ToggleBillContext | undefined {
  const current = findBill(qc, id);
  if (!current) return undefined;
  setBillActive(qc, id, active);
  return { id, previous: current.active };
}

/** Restore only the bill this request changed, leaving other toggles alone. */
export function rollbackBillToggle(qc: QueryClient, context: ToggleBillContext | undefined): void {
  if (!context) return;
  setBillActive(qc, context.id, context.previous);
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

// Toggles the server has answered, by their variables: one stays pending while the lists are read.
const answered = new WeakSet<object>();

/**
 * Marks a toggle as answered and says whether no other one under `mutationKey` still
 * waits. Only then are the lists read again: earlier, the read would move the waiting
 * switches back.
 */
export function isLastAnswer(
  qc: QueryClient,
  mutationKey: readonly unknown[],
  variables: object,
): boolean {
  answered.add(variables);
  return (
    qc.isMutating({
      mutationKey,
      predicate: (mutation) => !answered.has(mutation.state.variables as object),
    }) === 0
  );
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
    onSettled: (_data, _error, variables: UpdateBillVariables) =>
      isLastAnswer(qc, walletKeys.updateBill, variables)
        ? qc.invalidateQueries({ queryKey: walletKeys.all })
        : undefined,
  };
}
