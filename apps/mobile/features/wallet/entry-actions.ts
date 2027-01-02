import type { QueryClient } from "@tanstack/react-query";

import type { ConfirmEntryVariables } from "./confirm-entry";
import { walletKeys } from "./query-keys";

export type EntryAction = "confirm" | "unconfirm" | "unskip" | "skip";

const ENTRY_ACTION_KEYS: Record<EntryAction, readonly unknown[]> = {
  confirm: walletKeys.confirmEntry,
  unconfirm: walletKeys.unconfirmEntry,
  unskip: walletKeys.unskipEntry,
  skip: walletKeys.skipEntry,
};

/** The ledger entry behind an action's variables: confirm sends an object, the rest an id. */
export function entryIdOf(variables: unknown): string | undefined {
  if (typeof variables === "string") return variables;
  return (variables as ConfirmEntryVariables | undefined)?.entryId;
}

/** Whether the action on this ledger entry has a request in flight, read from the client. */
export function isEntryActionPending(
  qc: QueryClient,
  action: EntryAction,
  entryId: string,
): boolean {
  return (
    qc.isMutating({
      mutationKey: ENTRY_ACTION_KEYS[action],
      predicate: (mutation) => entryIdOf(mutation.state.variables) === entryId,
    }) > 0
  );
}
