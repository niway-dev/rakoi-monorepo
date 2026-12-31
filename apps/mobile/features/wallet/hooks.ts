import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { unwrap } from "@/features/expenses/envelope";
import type { ApiEnvelope } from "@/features/expenses/types";
import { apiFetch } from "@/lib/api-client";
import { walletKeys } from "./query-keys";
import type {
  CreateBillInput,
  CreateEntryInput,
  LedgerEntry,
  RecurringBill,
  WalletDashboard,
} from "./types";

export function useWalletDashboard(month: string) {
  return useQuery({
    queryKey: walletKeys.dashboard(month),
    queryFn: async () =>
      unwrap(
        await apiFetch<ApiEnvelope<WalletDashboard>>("/api/v1/wallet/dashboard", {
          params: { month },
        }),
      ),
    // While another month loads, the one on screen stays until the new one arrives.
    placeholderData: keepPreviousData,
  });
}

export function useCreateBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateBillInput) =>
      unwrap(
        await apiFetch<ApiEnvelope<RecurringBill>>("/api/v1/wallet/bills", {
          method: "POST",
          body: input,
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
  });
}

export function useCreateEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateEntryInput) =>
      unwrap(
        await apiFetch<ApiEnvelope<LedgerEntry>>("/api/v1/wallet/entries", {
          method: "POST",
          body: input,
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
  });
}

/** Undo a bill marked as paid: the id is the ledger entry, despite the path. */
export function useUnconfirmEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (entryId: string) =>
      unwrap(
        await apiFetch<ApiEnvelope<{ ok: boolean }>>(
          `/api/v1/wallet/bill-entries/${entryId}/unconfirm`,
          { method: "POST", body: {} },
        ),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
  });
}

/** Bring a skipped bill back to pending. */
export function useUnskipEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (entryId: string) =>
      unwrap(
        await apiFetch<ApiEnvelope<LedgerEntry>>(`/api/v1/wallet/entries/${entryId}/unskip`, {
          method: "PATCH",
          body: {},
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
  });
}

/** Mark a pending bill as paid. */
export function useConfirmEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (entryId: string) =>
      unwrap(
        await apiFetch<ApiEnvelope<LedgerEntry>>(`/api/v1/wallet/entries/${entryId}/confirm`, {
          method: "PATCH",
          body: {},
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
  });
}
