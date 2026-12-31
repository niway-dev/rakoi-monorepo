import type { QueryClient } from "@tanstack/react-query";

import { walletKeys } from "./query-keys";

export type EntryAction = "confirm" | "unconfirm" | "unskip";

export const ENTRY_ACTION_KEYS: Record<EntryAction, readonly unknown[]> = {
  confirm: walletKeys.confirmEntry,
  unconfirm: walletKeys.unconfirmEntry,
  unskip: walletKeys.unskipEntry,
};

/** Whether the action on this ledger entry has a request in flight, read from the client. */
export function isEntryActionPending(
  qc: QueryClient,
  action: EntryAction,
  entryId: string,
): boolean {
  return (
    qc.isMutating({
      mutationKey: ENTRY_ACTION_KEYS[action],
      predicate: (mutation) => mutation.state.variables === entryId,
    }) > 0
  );
}

/** Drop earlier failures of ledger entry actions, so only the new one shows. */
export function clearFailedEntryActions(qc: QueryClient): void {
  const cache = qc.getMutationCache();
  for (const key of Object.values(ENTRY_ACTION_KEYS)) {
    for (const mutation of cache.findAll({ mutationKey: key, status: "error" })) {
      cache.remove(mutation);
    }
  }
}
