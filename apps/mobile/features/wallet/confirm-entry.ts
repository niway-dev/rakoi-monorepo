/** What a confirm needs: the entry, and the amount and note the person sees. */
export interface ConfirmEntryVariables {
  entryId: string;
  amount: number;
  note?: string | null;
}

/** The amount always travels: without one the server keeps an expense's old amount. */
export function confirmEntryBody({ amount, note }: ConfirmEntryVariables): {
  amount: number;
  note?: string;
} {
  return { amount, ...(note ? { note } : {}) };
}
