import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { unwrap } from "@/features/expenses/envelope";
import type { ApiEnvelope } from "@/features/expenses/types";
import { apiFetch } from "@/lib/api-client";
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

export function useGroupRecurring() {
  return useQuery({
    queryKey: walletKeys.groupRecurring,
    queryFn: async () =>
      unwrap(await apiFetch<ApiEnvelope<GroupRecurring[]>>("/api/v1/wallet/group-recurring")),
  });
}

export interface UpdateBillVariables {
  id: string;
  active: boolean;
}

/** Turn a recurring bill on or off, moving the switch before the server answers. */
export function useUpdateBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: UpdateBillVariables) =>
      unwrap(
        await apiFetch<ApiEnvelope<RecurringBill>>(`/api/v1/wallet/bills/${id}`, {
          method: "PATCH",
          body: { active },
        }),
      ),
    onMutate: async ({ id, active }) => {
      await qc.cancelQueries({ queryKey: walletKeys.bills });
      const previous = qc.getQueryData<RecurringBill[]>(walletKeys.bills);
      qc.setQueryData<RecurringBill[]>(walletKeys.bills, (old) =>
        old?.map((bill) => (bill.id === id ? { ...bill, active } : bill)),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous !== undefined) {
        qc.setQueryData(walletKeys.bills, context.previous);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.all }),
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
