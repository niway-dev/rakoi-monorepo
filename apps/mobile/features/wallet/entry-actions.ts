import type { QueryClient } from "@tanstack/react-query";

import { walletKeys } from "./query-keys";

export type EntryAction = "confirm" | "unconfirm" | "unskip";

const ENTRY_ACTION_KEYS: Record<EntryAction, readonly unknown[]> = {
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
