import type { MutationOptions, QueryClient } from "@tanstack/react-query";

import type { RecurringConfig } from "@/features/expenses/types";
import { isLastAnswer } from "@/features/wallet/bill-toggle";
import { walletKeys } from "@/features/wallet/query-keys";

/**
 * The switches of a group's "Fijos", as Billetera's in `features/wallet/bill-toggle.ts`.
 * `listKey` is the query key of that group's list.
 */

export interface ToggleConfigVariables {
  id: string;
  active: boolean;
}

export interface ToggleConfigContext {
  id: string;
  previous: boolean;
}

export const configToggleKey = (listKey: readonly unknown[]) => [...listKey, "toggle"];

function setConfigActive(
  qc: QueryClient,
  listKey: readonly unknown[],
  id: string,
  isActive: boolean,
): void {
  qc.setQueryData<RecurringConfig[]>(listKey, (configs) =>
    configs?.map((config) => (config.id === id ? { ...config, isActive } : config)),
  );
}

/** Whether the item has a request in flight, read from the client so it survives remounts. */
export function isConfigPending(qc: QueryClient, listKey: readonly unknown[], id: string): boolean {
  return (
    qc.isMutating({
      mutationKey: configToggleKey(listKey),
      predicate: (mutation) =>
        (mutation.state.variables as ToggleConfigVariables | undefined)?.id === id,
    }) > 0
  );
}

/** Drop earlier failures when a new toggle starts, so only its own error shows. */
export function clearFailedConfigToggles(qc: QueryClient, listKey: readonly unknown[]): void {
  const cache = qc.getMutationCache();
  for (const mutation of cache.findAll({
    mutationKey: configToggleKey(listKey),
    status: "error",
  })) {
    cache.remove(mutation);
  }
}

/** Mutation callbacks shared by the hook and its cache-level tests. */
export function configToggleHandlers(
  qc: QueryClient,
  listKey: readonly unknown[],
): Omit<
  MutationOptions<unknown, Error, ToggleConfigVariables, ToggleConfigContext | undefined>,
  "mutationFn"
> {
  return {
    mutationKey: configToggleKey(listKey),
    // Moves one switch before the server answers.
    onMutate: async ({ id, active }: ToggleConfigVariables) => {
      await qc.cancelQueries({ queryKey: listKey });
      const current = qc
        .getQueryData<RecurringConfig[]>(listKey)
        ?.find((config) => config.id === id);
      if (!current) return undefined;
      setConfigActive(qc, listKey, id, active);
      return { id, previous: current.isActive };
    },
    // Only the row this request changed, leaving the other switches alone.
    onError: (_error, _variables, context) => {
      if (context) setConfigActive(qc, listKey, context.id, context.previous);
    },
    // Billetera's "Fijos" shows your share of each one.
    onSettled: (_data, _error, variables: ToggleConfigVariables) =>
      isLastAnswer(qc, configToggleKey(listKey), variables)
        ? Promise.all([
            qc.invalidateQueries({ queryKey: listKey }),
            qc.invalidateQueries({ queryKey: walletKeys.all }),
          ])
        : undefined,
  };
}
