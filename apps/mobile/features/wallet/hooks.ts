import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { unwrap } from "@/features/expenses/envelope";
import type { ApiEnvelope } from "@/features/expenses/types";
import { apiFetch } from "@/lib/api-client";
import { billToggleHandlers } from "./bill-toggle";
import type { UpdateBillVariables } from "./bill-toggle";
import { confirmEntryBody } from "./confirm-entry";
import type { ConfirmEntryVariables } from "./confirm-entry";
import { sendSaveRequests } from "./edit-bill";
import type { SaveRequest } from "./edit-bill";
import { walletKeys } from "./query-keys";
import type {
  CreateBillInput,
  CreateEntryInput,
  GroupRecurring,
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

export function useBills() {
  return useQuery({
    queryKey: walletKeys.bills,
    queryFn: async () =>
      unwrap(await apiFetch<ApiEnvelope<RecurringBill[]>>("/api/v1/wallet/bills")),
  });
}

/** Recurring income bills; the API hides them unless `type` is asked for. */
export function useIncomeBills() {
  return useQuery({
    queryKey: walletKeys.incomeBills,
    queryFn: async () =>
      unwrap(
        await apiFetch<ApiEnvelope<RecurringBill[]>>("/api/v1/wallet/bills", {
          params: { type: "income" },
        }),
      ),
  });
}

export function useGroupRecurring() {
  return useQuery({
    queryKey: walletKeys.groupRecurring,
    queryFn: async () =>
      unwrap(await apiFetch<ApiEnvelope<GroupRecurring[]>>("/api/v1/wallet/group-recurring")),
  });
}

export type { UpdateBillVariables } from "./bill-toggle";

/** Turn a recurring bill on or off, moving the switch before the server answers. */
export function useUpdateBill() {
  const qc = useQueryClient();
  return useMutation({
    ...billToggleHandlers(qc),
    mutationFn: async ({ id, active }: UpdateBillVariables) =>
      unwrap(
        await apiFetch<ApiEnvelope<RecurringBill>>(`/api/v1/wallet/bills/${id}`, {
          method: "PATCH",
          body: { active },
        }),
      ),
  });
}

/** Save the edit screen of a fixed item; the requests come from `buildSavePlan`. */
export function useSaveBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: walletKeys.saveBill,
    mutationFn: (requests: SaveRequest[]) =>
      sendSaveRequests(requests, async ({ path, body }) =>
        unwrap(await apiFetch<ApiEnvelope<unknown>>(path, { method: "PATCH", body })),
      ),
    // A save that failed halfway changed the item too.
    onSettled: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
  });
}

export function useDeleteBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: walletKeys.deleteBill,
    mutationFn: async (id: string) =>
      unwrap(
        await apiFetch<ApiEnvelope<{ ok: boolean }>>(`/api/v1/wallet/bills/${id}`, {
          method: "DELETE",
        }),
      ),
    // Not awaited: the screen leaves at once instead of reading the deleted item again.
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: walletKeys.all });
    },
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
    mutationKey: walletKeys.unconfirmEntry,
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

/** Leave a pending bill out of its month. */
export function useSkipEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: walletKeys.skipEntry,
    mutationFn: async (entryId: string) =>
      unwrap(
        await apiFetch<ApiEnvelope<LedgerEntry>>(`/api/v1/wallet/entries/${entryId}/skip`, {
          method: "PATCH",
          body: {},
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
  });
}

/** Bring a skipped bill back to pending. */
export function useUnskipEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: walletKeys.unskipEntry,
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
    mutationKey: walletKeys.confirmEntry,
    mutationFn: async (variables: ConfirmEntryVariables) =>
      unwrap(
        await apiFetch<ApiEnvelope<LedgerEntry>>(
          `/api/v1/wallet/entries/${variables.entryId}/confirm`,
          { method: "PATCH", body: confirmEntryBody(variables) },
        ),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
  });
}
